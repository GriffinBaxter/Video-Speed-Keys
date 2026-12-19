(() => {
    const VSK = (globalThis.VSK ||= {});

    const STEP_OPTIONS = [0.1, 0.25, 0.5, 1];
    const OVERLAY_POSITIONS = ["top-right", "top-left", "bottom-right", "bottom-left"];
    const DISABLED_SITES_KEY = "disabledSites";

    const LIMITS = {
        speedMin: 0.1,
        speedMax: 16,
        overlayMinMs: 200,
        overlayMaxMs: 10000
    };

    VSK.LIMITS = LIMITS;
    VSK.STEP = 0.25;
    VSK.STEP_OPTIONS = STEP_OPTIONS;
    VSK.OVERLAY_POSITIONS = OVERLAY_POSITIONS;
    VSK.DISABLED_SITES_KEY = DISABLED_SITES_KEY;

    VSK.ACTION_DEFINITIONS = [
        {
            id: "speedUp",
            label: "Speed up",
            description: "Increase the playback speed by the selected step."
        },
        {
            id: "speedDown",
            label: "Speed down",
            description: "Decrease the playback speed by the selected step."
        },
        {
            id: "reset",
            label: "Reset speed",
            description: "Return to normal playback speed."
        },
        {
            id: "overlay",
            label: "Show speed",
            description: "Show the current speed without changing it."
        }
    ];

    VSK.DEFAULT_SETTINGS = {
        minSpeed: 0.25,
        maxSpeed: 2,
        step: 0.25,
        overlayDurationMs: 1000,
        overlayPosition: "top-right",
        bindings: {
            speedUp: [{ key: "+" }, { key: "=" }],
            speedDown: [{ key: "-" }],
            reset: [{ key: "*" }],
            overlay: [{ key: "z" }]
        }
    };

    const siteRegistry = globalThis.__vskSiteRegistry;
    const SITE_SHORTCUTS = [];
    if (siteRegistry) {
        const sites = Array.isArray(siteRegistry.SITES) ? [...siteRegistry.SITES] : [];
        sites.push(siteRegistry.DEFAULT_SITE);
        for (const site of sites) {
            if (!site || !Array.isArray(site.shortcuts) || site.shortcuts.length === 0) {
                continue;
            }
            SITE_SHORTCUTS.push({
                label: site.label,
                shortcuts: site.shortcuts
            });
        }
    }

    const KEY_LABELS = {
        "Space": "Space",
        "ArrowUp": "Up",
        "ArrowDown": "Down",
        "ArrowLeft": "Left",
        "ArrowRight": "Right",
        "Escape": "Esc",
        "PageUp": "PgUp",
        "PageDown": "PgDn"
    };

    const MAC = /mac|iphone|ipad|ipod/i.test(navigator.userAgent);

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    function round(value) {
        return Math.round(value * 1000) / 1000;
    }

    function clampNumber(value, min, max, fallback) {
        const number = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(number)) {
            return fallback;
        }
        return round(clamp(number, min, max));
    }

    function normaliseEventKey(key) {
        if (typeof key !== "string" || key.length === 0) {
            return "";
        }
        if (key === " ") {
            return "Space";
        }
        return key.length === 1 ? key.toLowerCase() : key;
    }

    function isLetterKey(key) {
        return key.length === 1 && key.toLowerCase() !== key.toUpperCase();
    }

    function normaliseShift(value) {
        return value === true ? true : value === false ? false : null;
    }

    function normaliseBinding(value) {
        const candidate = typeof value === "string" ? { key: value } : value;
        if (!candidate || typeof candidate.key !== "string") {
            return null;
        }
        const key = normaliseEventKey(candidate.key);
        if (!key || key === "Escape") {
            return null;
        }
        let shift = normaliseShift(candidate.shift);
        if (shift === null && isLetterKey(key)) {
            shift = false;
        }
        return {
            key,
            shift,
            ctrl: candidate.ctrl === true,
            alt: candidate.alt === true,
            meta: candidate.meta === true
        };
    }

    function bindingFromEvent(event) {
        if (!event || typeof event.key !== "string" || event.key.length === 0) {
            return null;
        }
        const key = normaliseEventKey(event.key);
        if (!isValidCaptureKey(key)) {
            return null;
        }
        const recordsShift = key.length > 1 || isLetterKey(key);
        return {
            key,
            shift: recordsShift ? event.shiftKey === true : null,
            ctrl: event.ctrlKey === true,
            alt: event.altKey === true,
            meta: event.metaKey === true
        };
    }

    function bindingId(binding) {
        const shift = binding.shift === true ? 1 : binding.shift === false ? 0 : 2;
        return `${shift}${binding.ctrl ? 1 : 0}${binding.alt ? 1 : 0}${binding.meta ? 1 : 0}:${binding.key}`;
    }

    function normaliseBindingList(value, fallback) {
        const source = Array.isArray(value) ? value : fallback;
        const seen = new Set();
        const result = [];
        for (const entry of source) {
            const binding = normaliseBinding(entry);
            if (!binding) {
                continue;
            }
            const id = bindingId(binding);
            if (seen.has(id)) {
                continue;
            }
            seen.add(id);
            result.push(binding);
        }
        return result;
    }

    function normaliseSettings(value) {
        const source = value && typeof value === "object" ? value : {};
        let minSpeed = clampNumber(source.minSpeed, LIMITS.speedMin, LIMITS.speedMax, VSK.DEFAULT_SETTINGS.minSpeed);
        let maxSpeed = clampNumber(source.maxSpeed, LIMITS.speedMin, LIMITS.speedMax, VSK.DEFAULT_SETTINGS.maxSpeed);

        if (minSpeed > maxSpeed) {
            [minSpeed, maxSpeed] = [maxSpeed, minSpeed];
        }

        const stepValue = Number(source.step);
        const step = STEP_OPTIONS.includes(stepValue) ? stepValue : VSK.DEFAULT_SETTINGS.step;
        const overlayDurationMs = Math.round(
            clampNumber(
                source.overlayDurationMs,
                LIMITS.overlayMinMs,
                LIMITS.overlayMaxMs,
                VSK.DEFAULT_SETTINGS.overlayDurationMs
            )
        );
        const overlayPosition = OVERLAY_POSITIONS.includes(source.overlayPosition)
            ? source.overlayPosition
            : VSK.DEFAULT_SETTINGS.overlayPosition;

        const bindingSource = source.bindings && typeof source.bindings === "object" ? source.bindings : {};
        const bindings = {};

        for (const action of VSK.ACTION_DEFINITIONS) {
            const hasValue = Object.prototype.hasOwnProperty.call(bindingSource, action.id);
            bindings[action.id] = normaliseBindingList(
                hasValue ? bindingSource[action.id] : VSK.DEFAULT_SETTINGS.bindings[action.id],
                VSK.DEFAULT_SETTINGS.bindings[action.id]
            );
        }

        return {
            minSpeed,
            maxSpeed,
            step,
            overlayDurationMs,
            overlayPosition,
            bindings
        };
    }

    function clampSpeed(value, settings) {
        const speed = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(speed) || speed <= 0) {
            return null;
        }
        return round(clamp(speed, settings.minSpeed, settings.maxSpeed));
    }

    function resetRate(settings) {
        return round(clamp(1, settings.minSpeed, settings.maxSpeed));
    }

    function stepRate(current, direction, settings) {
        const { minSpeed, maxSpeed } = settings;
        const step = Number.isFinite(settings.step) && settings.step > 0
            ? settings.step
            : VSK.DEFAULT_SETTINGS.step;
        const start = Number.isFinite(current) && current > 0
            ? clamp(current, minSpeed, maxSpeed)
            : resetRate(settings);
        const next = start + Math.sign(direction) * step;
        return round(clamp(next, minSpeed, maxSpeed));
    }

    function isIpv4(hostname) {
        if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) {
            return false;
        }
        return hostname.split(".").every((part) => Number(part) <= 255);
    }

    function normaliseHostname(value) {
        if (typeof value !== "string") {
            return null;
        }
        let text = value.trim().toLowerCase();
        if (!text) {
            return null;
        }
        text = text.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
        if (!text) {
            return null;
        }
        let url;
        try {
            url = new URL(`http://${text}`);
        } catch (error) {
            return null;
        }
        if (url.username || url.password) {
            return null;
        }
        let hostname = url.hostname.toLowerCase();
        if (hostname.endsWith(".")) {
            hostname = hostname.slice(0, -1);
        }
        if (!hostname || hostname.length > 253) {
            return null;
        }
        if (hostname.startsWith("[")) {
            return /^\[[0-9a-f:.]+\]$/i.test(hostname) ? hostname : null;
        }
        if (hostname.includes(":") || hostname.includes("[") || hostname.includes("]")) {
            return null;
        }
        if (isIpv4(hostname)) {
            return hostname;
        }
        if (/^[0-9.]+$/.test(hostname)) {
            return null;
        }
        const labels = hostname.split(".");
        if (labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
            return null;
        }
        return hostname;
    }

    function normaliseDisabledSites(value) {
        if (!Array.isArray(value)) {
            return [];
        }
        const sites = [];
        for (const item of value) {
            const hostname = normaliseHostname(item);
            if (!hostname || sites.includes(hostname)) {
                continue;
            }
            sites.push(hostname);
        }
        return sites;
    }

    function formatRate(rate) {
        return `${round(rate)}x`;
    }

    function isEditableTarget(target) {
        if (!target || target.nodeType !== Node.ELEMENT_NODE) {
            return false;
        }
        if (target.isContentEditable) {
            return true;
        }
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
            return true;
        }
        return typeof target.closest === "function" && target.closest("[contenteditable]") !== null;
    }

    function matchesBinding(event, binding) {
        if (!binding) {
            return false;
        }
        if (event.ctrlKey !== binding.ctrl || event.altKey !== binding.alt || event.metaKey !== binding.meta) {
            return false;
        }
        if (binding.shift === true && !event.shiftKey) {
            return false;
        }
        if (binding.shift === false && event.shiftKey) {
            return false;
        }
        return normaliseEventKey(event.key) === binding.key;
    }

    function actionForEvent(event, bindings) {
        if (!event.key || event.isComposing) {
            return null;
        }
        for (const action of VSK.ACTION_DEFINITIONS) {
            const list = bindings[action.id] || [];
            for (const binding of list) {
                if (matchesBinding(event, binding)) {
                    return action.id;
                }
            }
        }
        return null;
    }

    function formatBinding(binding) {
        const parts = [];
        if (binding.ctrl) {
            parts.push(MAC ? "Control" : "Ctrl");
        }
        if (binding.alt) {
            parts.push(MAC ? "Option" : "Alt");
        }
        if (binding.shift === true) {
            parts.push("Shift");
        }
        if (binding.meta) {
            parts.push(MAC ? "Command" : "Meta");
        }
        const label = binding.shift === true && isLetterKey(binding.key)
            ? binding.key.toUpperCase()
            : binding.key;
        parts.push(KEY_LABELS[label] || label);
        return parts.join(" + ");
    }

    function findShortcutConflicts(binding) {
        if (!binding || binding.ctrl || binding.alt || binding.meta || binding.shift === true) {
            return [];
        }
        const conflicts = [];
        for (const site of SITE_SHORTCUTS) {
            const match = site.shortcuts.find((shortcut) => shortcut.key === binding.key);
            if (match) {
                conflicts.push({ site: site.label, description: match.description });
            }
        }
        return conflicts;
    }

    function isModifierKey(key) {
        return key === "Control" || key === "Shift" || key === "Alt" || key === "Meta" || key === "AltGraph";
    }

    function isValidCaptureKey(key) {
        return Boolean(key) &&
            key !== "Dead" &&
            key !== "Unidentified" &&
            key !== "Process" &&
            key !== "Escape" &&
            !isModifierKey(key);
    }

    VSK.normaliseEventKey = normaliseEventKey;
    VSK.normaliseBinding = normaliseBinding;
    VSK.bindingFromEvent = bindingFromEvent;
    VSK.normaliseSettings = normaliseSettings;
    VSK.bindingId = bindingId;
    VSK.clampSpeed = clampSpeed;
    VSK.resetRate = resetRate;
    VSK.normaliseHostname = normaliseHostname;
    VSK.normaliseDisabledSites = normaliseDisabledSites;
    VSK.stepRate = stepRate;
    VSK.formatRate = formatRate;
    VSK.formatBinding = formatBinding;
    VSK.findShortcutConflicts = findShortcutConflicts;
    VSK.isEditableTarget = isEditableTarget;
    VSK.matchesBinding = matchesBinding;
    VSK.actionForEvent = actionForEvent;
    VSK.isModifierKey = isModifierKey;
    VSK.isValidCaptureKey = isValidCaptureKey;
})();
