import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function loadVsk() {
    const sandbox = {
        URL,
        navigator: { userAgent: "Mozilla/5.0 Chrome/120" }
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    for (const file of ["src/shared/sites.js", "src/shared/settings.js"]) {
        const fullPath = path.join(root, file);
        vm.runInContext(fs.readFileSync(fullPath, "utf8"), sandbox, { filename: fullPath });
    }
    return sandbox;
}

test("defaults include step, overlay position, and shortcut conflicts", () => {
    const { VSK } = loadVsk();
    const settings = VSK.normaliseSettings(null);
    assert.equal(settings.minSpeed, 0.25);
    assert.equal(settings.maxSpeed, 2);
    assert.equal(settings.step, 0.25);
    assert.equal(settings.overlayDurationMs, 1000);
    assert.equal(settings.overlayPosition, "top-right");

    const conflicts = VSK.findShortcutConflicts({ key: "f", shift: false, ctrl: false, alt: false, meta: false });
    assert.deepEqual(Array.from(conflicts, (item) => item.site), ["YouTube", "most video sites"]);
    assert.deepEqual(
        Array.from(
            VSK.findShortcutConflicts({ key: "k", shift: false, ctrl: false, alt: false, meta: false }),
            (item) => item.site
        ),
        ["YouTube"]
    );
    assert.equal(
        VSK.findShortcutConflicts({ key: "z", shift: false, ctrl: false, alt: false, meta: false }).length,
        0
    );
});

test("normaliseSettings validates step and overlay position and clamps ranges", () => {
    const { VSK } = loadVsk();

    const clamped = VSK.normaliseSettings({
        minSpeed: 3,
        maxSpeed: 1,
        step: "0.5",
        overlayDurationMs: 20,
        overlayPosition: "bottom-left"
    });
    assert.equal(clamped.minSpeed, 1);
    assert.equal(clamped.maxSpeed, 3);
    assert.equal(clamped.step, 0.5);
    assert.equal(clamped.overlayDurationMs, 200);
    assert.equal(clamped.overlayPosition, "bottom-left");

    const invalid = VSK.normaliseSettings({
        step: 0.33,
        overlayPosition: "center",
        overlayDurationMs: 999999
    });
    assert.equal(invalid.step, 0.25);
    assert.equal(invalid.overlayPosition, "top-right");
    assert.equal(invalid.overlayDurationMs, 10000);
});

test("stepRate uses the configured step and respects limits", () => {
    const { VSK } = loadVsk();
    const settings = VSK.normaliseSettings({ minSpeed: 0.25, maxSpeed: 2, step: 0.5 });

    assert.equal(VSK.stepRate(1, 1, settings), 1.5);
    assert.equal(VSK.stepRate(1, -1, settings), 0.5);
    assert.equal(VSK.stepRate(2, 1, settings), 2);
    assert.equal(VSK.stepRate(0.25, -1, settings), 0.25);
    assert.equal(VSK.stepRate(1.5, 1, VSK.normaliseSettings({ step: 0.1 })), 1.6);
});

test("bindings normalise, match events, and resolve actions", () => {
    const { VSK } = loadVsk();
    const bindings = VSK.normaliseSettings({
        bindings: {
            speedUp: [{ key: "=" }, { key: "A", shift: true }],
            speedDown: [{ key: "-" }],
            reset: [{ key: "*" }],
            overlay: [{ key: "z" }]
        }
    }).bindings;

    const event = (key, shiftKey = false) => ({ key, shiftKey, ctrlKey: false, altKey: false, metaKey: false });
    assert.equal(VSK.actionForEvent(event("="), bindings), "speedUp");
    assert.equal(VSK.actionForEvent(event("A", true), bindings), "speedUp");
    assert.equal(VSK.actionForEvent(event("A"), bindings), null);
    assert.equal(VSK.actionForEvent(event("-", true), bindings), "speedDown");
    assert.equal(VSK.bindingFromEvent(event(" ")).key, "Space");
    assert.equal(VSK.formatRate(0.25), "0.25x");
});

test("hostname normalisation and disabled site lists", () => {
    const { VSK } = loadVsk();

    assert.equal(VSK.normaliseHostname("HTTP://Example.COM:8096/path?q=1"), "example.com");
    assert.equal(VSK.normaliseHostname("localhost:3000"), "localhost");
    assert.equal(VSK.normaliseHostname("192.168.1.50"), "192.168.1.50");
    assert.equal(VSK.normaliseHostname("[::1]:8096"), "[::1]");
    assert.equal(VSK.normaliseHostname("example.com."), "example.com");
    assert.equal(VSK.normaliseHostname("bad host"), null);
    assert.equal(VSK.normaliseHostname("foo_bar.com"), null);
    assert.equal(VSK.normaliseHostname("999.1.1.1"), null);
    assert.equal(VSK.normaliseHostname("*.example.com"), null);
    assert.equal(VSK.normaliseHostname(""), null);

    assert.deepEqual(
        Array.from(
            VSK.normaliseDisabledSites(["Example.com", "example.com", "bad host", "localhost", "https://foo.com:8080/x"])
        ),
        ["example.com", "localhost", "foo.com"]
    );
    assert.equal(VSK.normaliseDisabledSites("example.com").length, 0);
});
