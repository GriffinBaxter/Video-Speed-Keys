import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function loadRegistry() {
    const sandbox = {};
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    const fullPath = path.join(root, "src/shared/sites.js");
    vm.runInContext(fs.readFileSync(fullPath, "utf8"), sandbox, { filename: fullPath });
    return sandbox.__vskSiteRegistry;
}

test("site lookup returns overrides for known hosts and null for defaults", () => {
    const registry = loadRegistry();
    assert.equal(registry.siteForHostname("www.youtube.com").id, "youtube");
    assert.equal(registry.siteForHostname("floatplane.com").id, "floatplane");
    assert.equal(registry.siteForHostname("www.netflix.com").id, "netflix");
    assert.equal(registry.siteForHostname("www.primevideo.com").id, "primevideo");
    assert.equal(registry.siteForHostname("www.amazon.com").id, "primevideo");
    assert.equal(registry.siteForHostname("example.com"), null);
});

test("default site config covers generic sites", () => {
    const registry = loadRegistry();
    assert.equal(registry.DEFAULT_SITE.id, "default");
    assert.equal(registry.DEFAULT_SITE.stickyMs, 1500);
    assert.ok(registry.DEFAULT_SITE.shortcuts.some((shortcut) => shortcut.key === "Space"));
    const youtube = registry.siteForHostname("youtube.com");
    assert.equal(youtube.stickyMs, 0);
    assert.ok(youtube.shortcuts.some((shortcut) => shortcut.key === "k"));
    assert.ok(youtube.shortcuts.some((shortcut) => shortcut.key === "5"));
});
