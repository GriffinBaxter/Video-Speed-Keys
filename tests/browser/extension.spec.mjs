import { chromium, expect, test } from "@playwright/test";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

let server;
let baseUrl;

function fixtureHtml(mode) {
    const decorative = mode === "decorative";
    const live = mode === "live";
    const fullscreenPage = mode === "fullscreen-page";
    const fullscreenVideo = mode === "fullscreen-video";
    const fullscreen = fullscreenPage || fullscreenVideo;
    return `<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>${mode}</title>
    <style>
        body { margin: 0; padding: 20px; background: #ddd; font-family: sans-serif; }
        video { display: block; background: #222; }
        #slider { width: 120px; margin-top: 12px; padding: 8px; background: #fff; }
    </style>
</head>
<body>
    <video id="video" width="640" height="360" ${decorative ? "autoplay loop muted playsinline" : ""}></video>
    ${mode === "slider" ? '<div id="slider" role="slider" tabindex="0" aria-label="Test slider">Slider</div>' : ""}
    ${fullscreen ? '<button id="fullscreen">Fullscreen</button>' : ""}
    <script>
        (() => {
            const video = document.getElementById("video");
            Object.defineProperty(video, "readyState", { get: () => 4, configurable: true });
            Object.defineProperty(video, "currentSrc", { get: () => "blob:test", configurable: true });
            Object.defineProperty(video, "paused", { get: () => false, configurable: true });
            Object.defineProperty(video, "ended", { get: () => false, configurable: true });
            Object.defineProperty(video, "muted", { get: () => ${decorative ? "true" : "false"}, configurable: true });
            Object.defineProperty(video, "duration", { get: () => ${live ? "Infinity" : "120"}, configurable: true });
            Object.defineProperty(video, "seekable", {
                get: () => (${live ? "{ length: 1, start: () => 0, end: () => 100 }" : "{ length: 0 }"}),
                configurable: true
            });
            ${live ? 'Object.defineProperty(video, "currentTime", { get: () => 100, set: () => {}, configurable: true });' : ""}
            video.getBoundingClientRect = () => ({
                width: 640, height: 360, top: 20, left: 20, right: 660, bottom: 380, x: 20, y: 20
            });
            ${fullscreen ? `
            document.getElementById("fullscreen").addEventListener("click", () => {
                if (${fullscreenVideo}) {
                    video.requestFullscreen();
                } else {
                    document.documentElement.requestFullscreen();
                }
            });` : ""}
            window.__keys = [];
            document.addEventListener("keydown", (event) => {
                window.__keys.push(event.key);
            });
        })();
    </script>
</body>
</html>`;
}

test.beforeAll(async () => {
    server = http.createServer((request, response) => {
        const mode = (request.url || "/").split("?")[0].replace(/^\//, "") || "video";
        const known = new Set(["video", "slider", "live", "decorative", "fullscreen-page", "fullscreen-video"]);
        if (!known.has(mode)) {
            response.writeHead(404);
            response.end("Not found");
            return;
        }
        response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        response.end(fixtureHtml(mode));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
});

let context;
let userDataDir;
let extensionId;
let worker;

test.beforeEach(async () => {
    userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vsk-test-"));
    context = await chromium.launchPersistentContext(userDataDir, {
        channel: "chromium",
        headless: true,
        args: [
            `--disable-extensions-except=${root}`,
            `--load-extension=${root}`
        ]
    });
    [worker] = context.serviceWorkers();
    if (!worker) {
        worker = await context.waitForEvent("serviceworker", { timeout: 10000 });
    }
    extensionId = worker.url().split("/")[2];
});

test.afterEach(async () => {
    await context.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
});

async function openOptions() {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/src/options/options.html`);
    await expect(page.locator("#shortcuts .shortcut-row")).toHaveCount(4);
    return page;
}

async function openFixture(mode) {
    const page = await context.newPage();
    await page.goto(`${baseUrl}/${mode}`);
    await page.waitForFunction(() => Array.isArray(window.__keys));
    return page;
}

async function readStorage(page, key) {
    return page.evaluate((storageKey) => chrome.storage.local.get(storageKey).then((stored) => stored[storageKey]), key);
}

test("shortcuts apply the selected step, sync across tabs, and position the overlay", async () => {
    const options = await openOptions();
    await options.selectOption("#speedStep", "0.5");
    await options.selectOption("#overlayPosition", "bottom-left");
    await expect(options.locator('.shortcut-row[data-action-id="speedUp"] .shortcut-description'))
        .toHaveText("Increase the playback speed by 0.5x.");
    await expect.poll(() => readStorage(options, "settings")).toMatchObject({
        step: 0.5,
        overlayPosition: "bottom-left"
    });

    const pageA = await openFixture("video");
    const pageB = await openFixture("video");
    await pageA.bringToFront();

    await pageA.keyboard.press("=");
    await expect.poll(() => pageA.evaluate(() => document.getElementById("video").playbackRate)).toBe(1.5);
    const overlay = pageA.locator("#video-speed-keys-overlay");
    await expect(overlay).toHaveClass(/visible/);
    await expect.poll(() => overlay.getAttribute("data-position")).toBe("bottom-left");
    const placement = await overlay.evaluate((element) => {
        const style = getComputedStyle(element);
        return { position: style.position, left: style.left, bottom: style.bottom, top: style.top, right: style.right };
    });
    expect(placement.position).toBe("fixed");
    expect(placement.left).toBe("20px");
    expect(placement.bottom).toBe("20px");
    expect(placement.top).not.toBe("20px");
    expect(placement.right).not.toBe("20px");
    expect(await pageA.evaluate(() => window.__keys)).toEqual([]);

    await expect.poll(() => pageB.evaluate(() => document.getElementById("video").playbackRate)).toBe(1.5);

    await pageA.keyboard.press("-");
    await expect.poll(() => pageA.evaluate(() => document.getElementById("video").playbackRate)).toBe(1);
});

async function expectOverlayInFullscreen(mode) {
    const page = await openFixture(mode);
    await page.locator("#fullscreen").click();
    await expect.poll(() => page.evaluate(() => {
        const element = document.fullscreenElement;
        return element ? element.tagName : null;
    })).toBe(mode === "fullscreen-video" ? "VIDEO" : "HTML");

    await page.keyboard.press("=");
    await expect.poll(() => page.evaluate(() => document.getElementById("video").playbackRate)).toBe(1.25);

    const overlay = page.locator("#video-speed-keys-overlay");
    await expect(overlay).toHaveClass(/visible/);
    await expect.poll(() => overlay.evaluate((element) => element.matches(":popover-open"))).toBe(true);

    const placement = await overlay.evaluate((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return {
            position: style.position,
            display: style.display,
            visibility: style.visibility,
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height
        };
    });
    expect(placement.position).toBe("fixed");
    expect(placement.display).not.toBe("none");
    expect(placement.visibility).toBe("visible");
    expect(placement.x).toBeGreaterThan(0);
    expect(placement.y).toBeGreaterThan(0);
    expect(placement.width).toBeGreaterThan(0);
    expect(placement.height).toBeGreaterThan(0);
    await page.close();
}

test("shows the overlay when the page element is fullscreen", async () => {
    await expectOverlayInFullscreen("fullscreen-page");
});

test("shows the overlay when the video element is fullscreen", async () => {
    await expectOverlayInFullscreen("fullscreen-video");
});

test("disabling a site resets its speed immediately and re-enabling restores the saved speed", async () => {
    const options = await openOptions();
    const page = await openFixture("video");
    await page.bringToFront();

    await page.keyboard.press("=");
    await expect.poll(() => page.evaluate(() => document.getElementById("video").playbackRate)).toBe(1.25);
    await expect.poll(() => readStorage(options, "videoSpeed")).toBe(1.25);

    await options.evaluate(() => chrome.storage.local.set({ disabledSites: ["127.0.0.1"] }));
    await expect.poll(() => page.evaluate(() => document.getElementById("video").playbackRate)).toBe(1);
    await expect(page.locator("#video-speed-keys-overlay")).not.toHaveClass(/visible/);

    await page.evaluate(() => { window.__keys = []; });
    await page.keyboard.press("=");
    expect(await page.evaluate(() => document.getElementById("video").playbackRate)).toBe(1);
    expect(await page.evaluate(() => window.__keys)).toEqual(["="]);

    await options.evaluate(() => chrome.storage.local.set({ disabledSites: [] }));
    await expect.poll(() => page.evaluate(() => document.getElementById("video").playbackRate)).toBe(1.25);
});

test("shortcuts ignore interactive controls, live streams, and decorative videos", async () => {
    const sliderPage = await openFixture("slider");
    await sliderPage.locator("#slider").focus();
    await sliderPage.keyboard.press("=");
    expect(await sliderPage.evaluate(() => document.getElementById("video").playbackRate)).toBe(1);
    expect(await sliderPage.evaluate(() => window.__keys)).toEqual(["="]);

    await sliderPage.evaluate(() => {
        document.getElementById("slider").blur();
        window.__keys = [];
    });
    await sliderPage.keyboard.press("=");
    await expect.poll(() => sliderPage.evaluate(() => document.getElementById("video").playbackRate)).toBe(1.25);
    expect(await sliderPage.evaluate(() => window.__keys)).toEqual([]);

    const livePage = await openFixture("live");
    await livePage.keyboard.press("=");
    expect(await livePage.evaluate(() => document.getElementById("video").playbackRate)).toBe(1);
    expect(await livePage.evaluate(() => window.__keys)).toEqual(["="]);

    const decorativePage = await openFixture("decorative");
    await decorativePage.keyboard.press("=");
    expect(await decorativePage.evaluate(() => document.getElementById("video").playbackRate)).toBe(1);
    expect(await decorativePage.evaluate(() => window.__keys)).toEqual(["="]);
});

test("options validate disabled sites, exit capture on Tab, and keep disabled sites on reset", async () => {
    const options = await openOptions();
    await expect(options.locator("#speedStep")).toHaveValue("0.25");
    await expect(options.locator("#overlayPosition")).toHaveValue("top-right");

    const plusChip = options.locator('.shortcut-row[data-action-id="speedUp"] .chip').first();
    await plusChip.click();
    await expect(options.locator(".chip.capturing")).toHaveText("Press keys…");
    await options.keyboard.press("Tab");
    await expect(options.locator(".chip.capturing")).toHaveCount(0);
    await expect(options.locator('.shortcut-row[data-action-id="speedUp"] .chip')).toHaveText(["+", "="]);
    expect(await options.evaluate(() => document.activeElement.className)).toBe("chip-remove");

    await options.fill("#disabledSiteInput", "bad host");
    await options.click("#disabledSiteAdd");
    await expect(options.locator("#disabledSiteError")).toBeVisible();

    await options.fill("#disabledSiteInput", "Example.COM:8080/path");
    await options.click("#disabledSiteAdd");
    await expect(options.locator(".site-item .site-host")).toHaveText(["example.com"]);
    await expect.poll(() => readStorage(options, "disabledSites")).toEqual(["example.com"]);

    await options.getByRole("button", { name: "Remove example.com" }).click();
    await expect(options.locator(".site-item")).toHaveCount(0);

    await options.fill("#disabledSiteInput", "example.com");
    await options.click("#disabledSiteAdd");
    await options.fill("#disabledSiteInput", "foo.test");
    await options.click("#disabledSiteAdd");
    await expect(options.locator(".site-item .site-host")).toHaveText(["example.com", "foo.test"]);

    await options.selectOption("#speedStep", "1");
    await options.selectOption("#overlayPosition", "bottom-right");
    await expect.poll(() => readStorage(options, "settings")).toMatchObject({
        step: 1,
        overlayPosition: "bottom-right",
        bindings: {
            speedUp: [
                { key: "+", shift: null, ctrl: false, alt: false, meta: false },
                { key: "=", shift: null, ctrl: false, alt: false, meta: false }
            ]
        }
    });

    options.once("dialog", (dialog) => dialog.accept());
    await options.click("#resetAll");
    await expect.poll(() => readStorage(options, "settings")).toMatchObject({
        step: 0.25,
        overlayPosition: "top-right"
    });
    expect(await readStorage(options, "disabledSites")).toEqual(["example.com", "foo.test"]);
});

test("popup toggles the exact current hostname", async () => {
    const options = await openOptions();
    const videoPage = await openFixture("video");
    await videoPage.bringToFront();
    await videoPage.keyboard.press("=");
    await expect.poll(() => videoPage.evaluate(() => document.getElementById("video").playbackRate)).toBe(1.25);
    await expect.poll(() => readStorage(options, "videoSpeed")).toBe(1.25);

    const popup = await context.newPage();
    await popup.addInitScript((targetUrl) => {
        const install = () => {
            if (window.chrome && chrome.tabs && chrome.tabs.query) {
                chrome.tabs.query = async () => [{ url: targetUrl }];
            } else {
                setTimeout(install, 0);
            }
        };
        install();
    }, `${baseUrl}/video`);
    await popup.goto(`chrome-extension://${extensionId}/src/popup/popup.html`);

    await expect(popup.locator("#site")).toHaveText("127.0.0.1");
    await expect(popup.locator("#status")).toHaveText("Enabled on this site");
    await popup.click("#toggleSite");
    await expect(popup.locator("#status")).toHaveText("Disabled on this site");
    await expect.poll(() => readStorage(options, "disabledSites")).toEqual(["127.0.0.1"]);
    await expect.poll(() => videoPage.evaluate(() => document.getElementById("video").playbackRate)).toBe(1);

    await popup.click("#toggleSite");
    await expect(popup.locator("#status")).toHaveText("Enabled on this site");
    await expect.poll(() => readStorage(options, "disabledSites")).toEqual([]);
    await expect.poll(() => videoPage.evaluate(() => document.getElementById("video").playbackRate)).toBe(1.25);
    await popup.close();
});
