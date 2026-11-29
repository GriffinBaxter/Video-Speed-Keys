#!/usr/bin/env node
"use strict";

// Regenerates the content script match patterns in manifest.json from
// src/shared/sites.js. Run without arguments to update the manifest, or with
// --check to verify that it is already in sync.

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const manifestPath = path.join(root, "manifest.json");
const sitesPath = path.join(root, "src/shared/sites.js");

function loadRegistry() {
    const sandbox = { globalThis: null };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(sitesPath, "utf8"), sandbox, { filename: sitesPath });
    if (!sandbox.__vskSiteRegistry) {
        throw new Error("src/shared/sites.js did not register any sites.");
    }
    return sandbox.__vskSiteRegistry;
}

function buildMatches(registry) {
    const matches = [];
    const seen = new Set();

    for (const site of registry.SITES) {
        const siteMatches = Array.isArray(site.matches) && site.matches.length > 0
            ? site.matches
            : site.hosts.map((host) => `*://*.${host}/*`);

        for (const pattern of siteMatches) {
            if (seen.has(pattern)) {
                throw new Error(`Duplicate match pattern for ${site.id}: ${pattern}`);
            }
            seen.add(pattern);
            matches.push(pattern);
        }
    }

    return matches;
}

function formatBlock(matches, eol) {
    return matches
        .map((pattern, index) => {
            const comma = index < matches.length - 1 ? "," : "";
            return `                ${JSON.stringify(pattern)}${comma}`;
        })
        .join(eol);
}

function main() {
    const matches = buildMatches(loadRegistry());
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const scripts = Array.isArray(manifest.content_scripts) ? manifest.content_scripts : [];

    if (scripts.length === 0) {
        throw new Error("manifest.json has no content_scripts to update.");
    }

    const expected = JSON.stringify(matches);
    const stale = scripts.filter((script) => JSON.stringify(script.matches) !== expected);

    if (process.argv.includes("--check")) {
        if (stale.length > 0) {
            console.error("Manifest content script matches are out of sync with src/shared/sites.js.");
            console.error("Run: node scripts/sync-site-matches.js");
            process.exitCode = 1;
            return;
        }
        console.log("Manifest content script matches are in sync with src/shared/sites.js.");
        return;
    }

    if (stale.length === 0) {
        console.log("Manifest content script matches are already in sync.");
        return;
    }

    const source = fs.readFileSync(manifestPath, "utf8");
    const eol = source.includes("\r\n") ? "\r\n" : "\n";
    const block = formatBlock(matches, eol);
    let replaced = 0;
    const updated = source.replace(/"matches": \[\r?\n[\s\S]*?\r?\n {12}\]/g, () => {
        replaced++;
        return `"matches": [${eol}${block}${eol}            ]`;
    });

    if (replaced !== scripts.length) {
        throw new Error(
            `Expected to update ${scripts.length} matches blocks but found ${replaced}. ` +
            "Update manifest.json by hand, or fix the formatting the script expects."
        );
    }

    fs.writeFileSync(manifestPath, updated);
    console.log(`Updated ${replaced} matches blocks with ${matches.length} patterns.`);
}

main();
