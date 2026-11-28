(() => {
    const VSK = (globalThis.VSK ||= {});

    const LIMITS = {
        speedMin: 0.1,
        speedMax: 16,
        incrementMin: 0.05,
        incrementMax: 8,
        overlayMinMs: 200,
        overlayMaxMs: 10000
    };

    VSK.LIMITS = LIMITS;

    VSK.ACTION_DEFINITIONS = [
        {
            id: "speedUp",
            label: "Speed up",
            description: "Increase the playback speed by one step."
        },
        {
            id: "speedDown",
            label: "Speed down",
            description: "Decrease the playback speed by one step."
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
        increment: 0.25,
        overlayDurationMs: 1000,
        bindings: {
            speedUp: [{ key: "+" }, { key: "=" }],
            speedDown: [{ key: "-" }],
            reset: [{ key: "*" }],
            overlay: [{ key: "z" }]
        }
    };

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

    function normaliseBinding(value) {
        const candidate = typeof value === "string" ? { key: value } : value;
        if (!candidate || typeof candidate.key !== "string") {
            return null;
        }
        const key = normaliseEventKey(candidate.key);
        if (!key) {
            return null;
        }
        return {
            key,
            ctrl: candidate.ctrl === true,
            alt: candidate.alt === true,
            meta: candidate.meta === true
        };
    }

    function bindingId(binding) {
        return `${binding.ctrl ? 1 : 0}${binding.alt ? 1 : 0}${binding.meta ? 1 : 0}:${binding.key}`;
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

        const increment = clampNumber(
            source.increment,
            LIMITS.incrementMin,
            LIMITS.incrementMax,
            VSK.DEFAULT_SETTINGS.increment
        );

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
            increment,
            overlayDurationMs,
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
        const { minSpeed, maxSpeed, increment } = settings;
        const start = Number.isFinite(current) && current > 0 ? current : resetRate(settings);

        if (direction > 0 && start >= maxSpeed) {
            return round(start);
        }
        if (direction < 0 && start <= minSpeed) {
            return round(start);
        }

        const position = (start - minSpeed) / increment;
        const steps = direction > 0
            ? Math.floor(position + 1e-6) + 1
            : Math.ceil(position - 1e-6) - 1;

        return round(clamp(minSpeed + steps * increment, minSpeed, maxSpeed));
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
        return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    }

    function matchesBinding(event, binding) {
        if (!binding) {
            return false;
        }
        if (event.ctrlKey !== binding.ctrl || event.altKey !== binding.alt || event.metaKey !== binding.meta) {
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
        if (binding.meta) {
            parts.push(MAC ? "Command" : "Meta");
        }
        parts.push(KEY_LABELS[binding.key] || binding.key);
        return parts.join(" + ");
    }

    function isModifierKey(key) {
        return key === "Control" || key === "Shift" || key === "Alt" || key === "Meta" || key === "AltGraph";
    }

    function isValidCaptureKey(key) {
        return Boolean(key) && key !== "Dead" && key !== "Unidentified" && key !== "Process" && !isModifierKey(key);
    }

    VSK.normaliseEventKey = normaliseEventKey;
    VSK.normaliseBinding = normaliseBinding;
    VSK.normaliseSettings = normaliseSettings;
    VSK.bindingId = bindingId;
    VSK.clampSpeed = clampSpeed;
    VSK.resetRate = resetRate;
    VSK.stepRate = stepRate;
    VSK.formatRate = formatRate;
    VSK.formatBinding = formatBinding;
    VSK.isEditableTarget = isEditableTarget;
    VSK.matchesBinding = matchesBinding;
    VSK.actionForEvent = actionForEvent;
    VSK.isModifierKey = isModifierKey;
    VSK.isValidCaptureKey = isValidCaptureKey;
})();
