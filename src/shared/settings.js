(() => {
    const VSK = (globalThis.VSK ||= {});

    const STEP = 0.25;

    const LIMITS = {
        speedMin: 0.1,
        speedMax: 16,
        overlayMinMs: 200,
        overlayMaxMs: 10000
    };

    VSK.LIMITS = LIMITS;
    VSK.STEP = STEP;

    VSK.ACTION_DEFINITIONS = [
        {
            id: "speedUp",
            label: "Speed up",
            description: `Increase the playback speed by ${STEP}x.`
        },
        {
            id: "speedDown",
            label: "Speed down",
            description: `Decrease the playback speed by ${STEP}x.`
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
        overlayDurationMs: 1000,
        bindings: {
            speedUp: [{ key: "+" }, { key: "=" }],
            speedDown: [{ key: "-" }],
            reset: [{ key: "*" }],
            overlay: [{ key: "z" }]
        }
    };

    const YOUTUBE_SHORTCUTS = [
        { key: "k", description: "play or pause" },
        { key: "j", description: "back 10 seconds" },
        { key: "l", description: "forward 10 seconds" },
        { key: "ArrowLeft", description: "back 5 seconds" },
        { key: "ArrowRight", description: "forward 5 seconds" },
        { key: "ArrowUp", description: "volume up" },
        { key: "ArrowDown", description: "volume down" },
        { key: "Space", description: "play or pause" },
        { key: "Home", description: "jump to the start" },
        { key: "End", description: "jump to the end" },
        { key: "f", description: "full screen" },
        { key: "t", description: "theatre mode" },
        { key: "i", description: "miniplayer" },
        { key: "m", description: "mute" },
        { key: "c", description: "captions" },
        { key: "<", description: "slower playback" },
        { key: ">", description: "faster playback" }
    ];

    for (let percent = 0; percent <= 90; percent += 10) {
        YOUTUBE_SHORTCUTS.push({ key: String(percent / 10), description: `jump to ${percent}%` });
    }

    const SITE_SHORTCUTS = [
        { label: "YouTube", shortcuts: YOUTUBE_SHORTCUTS },
        { label: "Floatplane", shortcuts: [] }
    ];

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

        const overlayDurationMs = Math.round(
            clampNumber(
                source.overlayDurationMs,
                LIMITS.overlayMinMs,
                LIMITS.overlayMaxMs,
                VSK.DEFAULT_SETTINGS.overlayDurationMs
            )
        );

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
            overlayDurationMs,
            bindings
        };
    }

    function normaliseSiteSpeeds(value) {
        if (!value || typeof value !== "object" || Array.isArray(value)) {
            return {};
        }
        const result = {};
        for (const [key, rate] of Object.entries(value)) {
            const speed = Number(rate);
            if (typeof key !== "string" || key.length === 0 || !Number.isFinite(speed) || speed <= 0) {
                continue;
            }
            result[key] = round(speed);
        }
        return result;
    }

    function siteKey(hostname) {
        if (typeof hostname !== "string") {
            return "default";
        }
        const host = hostname.trim().toLowerCase().replace(/^www\./, "");
        return host || "default";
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
        const start = Number.isFinite(current) && current > 0
            ? clamp(current, minSpeed, maxSpeed)
            : resetRate(settings);
        const next = start + Math.sign(direction) * STEP;
        return round(clamp(next, minSpeed, maxSpeed));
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
    VSK.normaliseSiteSpeeds = normaliseSiteSpeeds;
    VSK.siteKey = siteKey;
    VSK.bindingId = bindingId;
    VSK.clampSpeed = clampSpeed;
    VSK.resetRate = resetRate;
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
