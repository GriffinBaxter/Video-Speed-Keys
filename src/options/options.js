(() => {
    const VSK = globalThis.VSK;
    const STATUS_TIMEOUT_MS = 2000;

    const minInput = document.getElementById("minSpeed");
    const maxInput = document.getElementById("maxSpeed");
    const overlaySecondsInput = document.getElementById("overlaySeconds");
    const shortcutsContainer = document.getElementById("shortcuts");
    const rangeError = document.getElementById("rangeError");
    const shortcutError = document.getElementById("shortcutError");
    const shortcutWarning = document.getElementById("shortcutWarning");
    const status = document.getElementById("status");
    const resetShortcutsButton = document.getElementById("resetShortcuts");
    const resetAllButton = document.getElementById("resetAll");

    let settings = VSK.normaliseSettings(null);
    let capture = null;
    let statusTimer = 0;
    let lastWritten = "";

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined) {
            node.textContent = text;
        }
        return node;
    }

    function setStatus(text) {
        status.textContent = text;
        clearTimeout(statusTimer);
        if (text) {
            statusTimer = setTimeout(() => {
                status.textContent = "";
            }, STATUS_TIMEOUT_MS);
        }
    }

    function showRangeError(text) {
        rangeError.textContent = text;
        rangeError.hidden = !text;
    }

    function showShortcutError(text) {
        shortcutError.textContent = text;
        shortcutError.hidden = !text;
    }

    function cloneDefaults() {
        const bindings = {};
        for (const action of VSK.ACTION_DEFINITIONS) {
            bindings[action.id] = VSK.DEFAULT_SETTINGS.bindings[action.id].map((binding) => ({ ...binding }));
        }
        return VSK.normaliseSettings({ ...VSK.DEFAULT_SETTINGS, bindings });
    }

    function persist() {
        settings = VSK.normaliseSettings(settings);
        lastWritten = JSON.stringify(settings);
        try {
            const result = chrome.storage.local.set({ settings });
            if (result && typeof result.catch === "function") {
                result.catch(() => setStatus("Could not save"));
            }
            setStatus("Saved");
        } catch (error) {
            console.warn("Video Speed Keys: could not save settings.", error);
            setStatus("Could not save");
        }
    }

    function renderInputs(except) {
        if (except !== minInput) {
            minInput.value = String(settings.minSpeed);
        }
        if (except !== maxInput) {
            maxInput.value = String(settings.maxSpeed);
        }
        if (except !== overlaySecondsInput) {
            overlaySecondsInput.value = String(settings.overlayDurationMs / 1000);
        }
    }

    function joinList(items) {
        if (items.length <= 1) {
            return items.join("");
        }
        return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
    }

    function describeConflicts(conflicts) {
        const groups = new Map();
        for (const conflict of conflicts) {
            const sites = groups.get(conflict.description);
            if (sites) {
                sites.push(conflict.site);
            } else {
                groups.set(conflict.description, [conflict.site]);
            }
        }
        return [...groups.entries()]
            .map(([description, sites]) => `${description} on ${joinList(sites)}`)
            .join(", ");
    }

    function buildChip(actionId, binding, index) {
        const group = element("span", "chip-group");
        const capturing = capture && capture.actionId === actionId && capture.index === index;
        const chip = element("button", capturing ? "chip capturing" : "chip");
        chip.type = "button";

        if (capturing) {
            chip.textContent = "Press keys…";
            chip.setAttribute("aria-label", "Press the new shortcut, or Escape to cancel");
        } else {
            const conflicts = VSK.findShortcutConflicts(binding);
            chip.textContent = VSK.formatBinding(binding);
            chip.setAttribute(
                "aria-label",
                conflicts.length > 0
                    ? `Change shortcut ${VSK.formatBinding(binding)}, may conflict with ${describeConflicts(conflicts)}`
                    : `Change shortcut ${VSK.formatBinding(binding)}`
            );
            if (conflicts.length > 0) {
                group.classList.add("conflict");
                chip.title = `May also trigger ${describeConflicts(conflicts)}. Click to change.`;
            } else {
                chip.title = "Change shortcut";
            }
            chip.addEventListener("click", () => startCapture(actionId, index));
        }

        const remove = element("button", "chip-remove", "×");
        remove.type = "button";
        remove.title = "Remove shortcut";
        remove.setAttribute("aria-label", `Remove shortcut ${VSK.formatBinding(binding)}`);
        remove.addEventListener("click", () => removeBinding(actionId, index));

        group.append(chip, remove);
        return group;
    }

    function buildPlaceholderChip() {
        const chip = element("button", "chip capturing", "Press keys…");
        chip.type = "button";
        chip.setAttribute("aria-label", "Press the new shortcut, or Escape to cancel");
        return chip;
    }

    function renderWarnings() {
        const notices = [];
        for (const action of VSK.ACTION_DEFINITIONS) {
            for (const binding of settings.bindings[action.id] || []) {
                const conflicts = VSK.findShortcutConflicts(binding);
                if (conflicts.length === 0) {
                    continue;
                }
                notices.push(`${VSK.formatBinding(binding)} may also trigger ${describeConflicts(conflicts)}.`);
            }
        }
        shortcutWarning.textContent = notices.join(" ");
        shortcutWarning.hidden = notices.length === 0;
    }

    function renderShortcuts() {
        shortcutsContainer.replaceChildren();

        for (const action of VSK.ACTION_DEFINITIONS) {
            const row = element("div", "shortcut-row");
            const copy = element("div", "shortcut-copy");
            const label = element("div", "shortcut-label", action.label);
            const description = element("div", "shortcut-description", action.description);
            copy.append(label, description);

            const keys = element("div", "shortcut-keys");
            const bindings = settings.bindings[action.id] || [];

            bindings.forEach((binding, index) => {
                keys.append(buildChip(action.id, binding, index));
            });

            if (capture && capture.actionId === action.id && capture.index === null) {
                keys.append(buildPlaceholderChip());
            }

            const add = element("button", "chip-add", "Add");
            add.type = "button";
            add.title = `Add a shortcut for ${action.label.toLowerCase()}`;
            add.addEventListener("click", () => startCapture(action.id, null));
            keys.append(add);

            row.append(copy, keys);
            shortcutsContainer.append(row);
        }

        renderWarnings();

        if (capture) {
            const chip = shortcutsContainer.querySelector(".chip.capturing");
            if (chip) {
                chip.focus();
            }
        }
    }

    function render() {
        renderInputs();
        renderShortcuts();
    }

    function clearCaptureListeners() {
        document.removeEventListener("keydown", onCaptureKey, true);
        document.removeEventListener("mousedown", onDocumentMouseDown, true);
    }

    function cancelCapture(shouldRender = true) {
        if (!capture) {
            return;
        }
        clearCaptureListeners();
        capture = null;
        if (shouldRender) {
            renderShortcuts();
        }
    }

    function startCapture(actionId, index) {
        cancelCapture(false);
        clearCaptureListeners();
        capture = { actionId, index };
        document.addEventListener("keydown", onCaptureKey, true);
        document.addEventListener("mousedown", onDocumentMouseDown, true);
        renderShortcuts();
    }

    function onDocumentMouseDown(event) {
        const target = event.target;
        if (target instanceof Element && target.closest(".shortcut-keys")) {
            return;
        }
        cancelCapture();
    }

    function findBindingOwner(binding) {
        const id = VSK.bindingId(binding);
        for (const action of VSK.ACTION_DEFINITIONS) {
            const list = settings.bindings[action.id] || [];
            for (let index = 0; index < list.length; index++) {
                if (capture.actionId === action.id && capture.index === index) {
                    continue;
                }
                if (VSK.bindingId(list[index]) === id) {
                    return action.label;
                }
            }
        }
        return null;
    }

    function commitBinding(binding) {
        const owner = findBindingOwner(binding);
        if (owner) {
            showShortcutError(`${VSK.formatBinding(binding)} is already used for ${owner}.`);
            cancelCapture();
            return;
        }

        const actionId = capture.actionId;
        const index = capture.index;
        const list = [...(settings.bindings[actionId] || [])];

        if (index === null || index >= list.length) {
            list.push(binding);
        } else {
            list[index] = binding;
        }

        settings.bindings[actionId] = list;
        showShortcutError("");
        persist();
        cancelCapture(false);
        renderShortcuts();
    }

    function onCaptureKey(event) {
        event.preventDefault();
        event.stopPropagation();

        if (event.key === "Escape") {
            cancelCapture();
            return;
        }

        const binding = VSK.bindingFromEvent(event);
        if (!binding) {
            return;
        }

        commitBinding(binding);
    }

    function removeBinding(actionId, index) {
        cancelCapture(false);
        const list = [...(settings.bindings[actionId] || [])];
        list.splice(index, 1);
        settings.bindings[actionId] = list;
        showShortcutError("");
        persist();
        renderShortcuts();
    }

    function readRange() {
        const minSpeed = minInput.valueAsNumber;
        const maxSpeed = maxInput.valueAsNumber;
        const overlaySeconds = overlaySecondsInput.valueAsNumber;

        if (!Number.isFinite(minSpeed) || minSpeed < VSK.LIMITS.speedMin || minSpeed > VSK.LIMITS.speedMax) {
            return { error: `Minimum speed must be between ${VSK.LIMITS.speedMin} and ${VSK.LIMITS.speedMax}.` };
        }
        if (!Number.isFinite(maxSpeed) || maxSpeed < VSK.LIMITS.speedMin || maxSpeed > VSK.LIMITS.speedMax) {
            return { error: `Maximum speed must be between ${VSK.LIMITS.speedMin} and ${VSK.LIMITS.speedMax}.` };
        }
        if (minSpeed >= maxSpeed) {
            return { error: "Minimum speed must be lower than maximum speed." };
        }
        if (
            !Number.isFinite(overlaySeconds) ||
            overlaySeconds * 1000 < VSK.LIMITS.overlayMinMs ||
            overlaySeconds * 1000 > VSK.LIMITS.overlayMaxMs
        ) {
            return {
                error: `Overlay duration must be between ${VSK.LIMITS.overlayMinMs / 1000} and ${VSK.LIMITS.overlayMaxMs / 1000} seconds.`
            };
        }

        return {
            minSpeed,
            maxSpeed,
            overlayDurationMs: Math.round(overlaySeconds * 1000)
        };
    }

    function onRangeChange() {
        const result = readRange();
        if (result.error) {
            showRangeError(result.error);
            return;
        }

        showRangeError("");
        settings.minSpeed = result.minSpeed;
        settings.maxSpeed = result.maxSpeed;
        settings.overlayDurationMs = result.overlayDurationMs;
        persist();
    }

    function onResetShortcuts() {
        cancelCapture(false);
        const defaults = cloneDefaults();
        settings.bindings = defaults.bindings;
        showShortcutError("");
        persist();
        renderShortcuts();
        setStatus("Shortcuts reset");
    }

    function onResetAll() {
        if (!confirm("Restore all default settings?")) {
            return;
        }
        cancelCapture(false);
        settings = cloneDefaults();
        showRangeError("");
        showShortcutError("");
        persist();
        render();
        setStatus("Defaults restored");
    }

    function hasFocusedInput() {
        const active = document.activeElement;
        return active === minInput || active === maxInput || active === overlaySecondsInput;
    }

    function onStorageChanged(changes, areaName) {
        if (areaName !== "local" || !changes.settings || capture) {
            return;
        }
        const incoming = VSK.normaliseSettings(changes.settings.newValue);
        if (JSON.stringify(incoming) === lastWritten) {
            return;
        }
        settings = incoming;
        if (hasFocusedInput()) {
            renderInputs(document.activeElement);
            renderShortcuts();
        } else {
            render();
        }
        setStatus("Updated from another tab");
    }

    minInput.min = String(VSK.LIMITS.speedMin);
    minInput.max = String(VSK.LIMITS.speedMax);
    maxInput.min = String(VSK.LIMITS.speedMin);
    maxInput.max = String(VSK.LIMITS.speedMax);
    overlaySecondsInput.min = String(VSK.LIMITS.overlayMinMs / 1000);
    overlaySecondsInput.max = String(VSK.LIMITS.overlayMaxMs / 1000);

    for (const input of [minInput, maxInput, overlaySecondsInput]) {
        input.addEventListener("change", onRangeChange);
    }

    resetShortcutsButton.addEventListener("click", onResetShortcuts);
    resetAllButton.addEventListener("click", onResetAll);

    chrome.storage.local.get("settings").then((stored) => {
        settings = VSK.normaliseSettings(stored.settings);
        lastWritten = JSON.stringify(settings);
        render();
    }).catch(() => {
        render();
    }).finally(() => {
        try {
            chrome.storage.onChanged.addListener(onStorageChanged);
        } catch (error) {
            console.warn("Video Speed Keys: could not watch for changes from other tabs.", error);
        }
    });
})();
