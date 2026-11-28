(() => {
    const VSK = globalThis.VSK;
    const SET_RATE_EVENT = "vsk:set-rate";
    const QUERY_EVENT = "vsk:query";
    const SAVE_DELAY_MS = 250;

    let settings = VSK.normaliseSettings(null);
    let pendingSpeed = null;
    let saveTimer = 0;
    let hideTimer = 0;
    let overlayHost = null;
    let overlayPill = null;

    function queryPlayer() {
        const root = document.documentElement;
        document.dispatchEvent(new Event(QUERY_EVENT));
        const speed = Number(root.dataset.vskSpeed);
        return {
            available: root.dataset.vskAvailable === "1",
            speed: Number.isFinite(speed) && speed > 0 ? speed : null
        };
    }

    function setPlayerRate(rate) {
        const root = document.documentElement;
        const value = String(rate);
        if (root.dataset.vskRate !== value) {
            root.dataset.vskRate = value;
        }
        document.dispatchEvent(new Event(SET_RATE_EVENT));
        const applied = Number(root.dataset.vskSpeed);
        return Number.isFinite(applied) && applied > 0 ? applied : rate;
    }

    function persistSpeed(rate) {
        try {
            const result = chrome.storage.local.set({ videoSpeed: rate });
            if (result && typeof result.catch === "function") {
                result.catch(() => {});
            }
        } catch (error) {
            console.warn("Video Speed Keys: could not save the playback speed.", error);
        }
    }

    function flushPendingSpeed() {
        clearTimeout(saveTimer);
        saveTimer = 0;
        if (pendingSpeed === null) {
            return;
        }
        const speed = pendingSpeed;
        pendingSpeed = null;
        persistSpeed(speed);
    }

    function saveSpeed(rate) {
        pendingSpeed = rate;
        if (saveTimer === 0) {
            saveTimer = setTimeout(flushPendingSpeed, SAVE_DELAY_MS);
        }
    }

    function ensureOverlay() {
        if (overlayHost && overlayHost.isConnected) {
            return;
        }

        overlayHost = document.createElement("div");
        overlayHost.id = "video-speed-keys-overlay";
        const shadow = overlayHost.attachShadow({ mode: "closed" });
        const style = document.createElement("style");
        style.textContent = `
            :host {
                all: initial;
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 2147483647;
                pointer-events: none;
                font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
            }
            .pill {
                display: flex;
                align-items: center;
                justify-content: center;
                min-width: 72px;
                padding: 11px 16px;
                border-radius: 999px;
                background: rgba(12, 12, 14, 0.84);
                color: #ffffff;
                font-size: 18px;
                font-weight: 650;
                font-variant-numeric: tabular-nums;
                line-height: 1;
                letter-spacing: 0.01em;
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
                opacity: 0;
                transform: translateY(-6px) scale(0.96);
                transition: opacity 140ms ease, transform 140ms ease;
            }
            :host(.visible) .pill {
                opacity: 1;
                transform: none;
            }
            @media (prefers-reduced-motion: reduce) {
                .pill {
                    transition: none;
                }
            }
        `;
        overlayPill = document.createElement("div");
        overlayPill.className = "pill";
        overlayPill.setAttribute("role", "status");
        overlayPill.setAttribute("aria-live", "polite");
        overlayPill.setAttribute("aria-atomic", "true");
        shadow.append(style, overlayPill);
        mountOverlay();
    }

    function mountOverlay() {
        if (!overlayHost) {
            return;
        }
        let target = document.fullscreenElement;
        if (target && target.tagName === "VIDEO") {
            target = target.parentElement;
        }
        target = target || document.body || document.documentElement;
        if (overlayHost.parentNode !== target) {
            target.append(overlayHost);
        }
    }

    function showOverlay(rate) {
        ensureOverlay();
        mountOverlay();
        overlayPill.textContent = VSK.formatRate(rate);
        overlayHost.classList.add("visible");
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            overlayHost.classList.remove("visible");
        }, settings.overlayDurationMs);
    }

    function onKeyDown(event) {
        if (event.defaultPrevented || event.isComposing) {
            return;
        }

        const target = typeof event.composedPath === "function" ? event.composedPath()[0] : event.target;
        if (VSK.isEditableTarget(target)) {
            return;
        }

        const action = VSK.actionForEvent(event, settings.bindings);
        if (!action) {
            return;
        }

        const player = queryPlayer();
        if (!player.available) {
            return;
        }

        event.preventDefault();

        if (action === "overlay") {
            showOverlay(player.speed ?? VSK.resetRate(settings));
            return;
        }

        let next = player.speed ?? VSK.resetRate(settings);
        if (action === "speedUp") {
            next = VSK.stepRate(player.speed, 1, settings);
        } else if (action === "speedDown") {
            next = VSK.stepRate(player.speed, -1, settings);
        } else if (action === "reset") {
            next = VSK.resetRate(settings);
        }

        const applied = setPlayerRate(next);
        showOverlay(applied);
        saveSpeed(applied);
    }

    function applyStoredSpeed(value) {
        if (value === undefined || value === null) {
            return;
        }
        const speed = VSK.clampSpeed(value, settings);
        if (speed === null) {
            return;
        }
        setPlayerRate(speed);
        if (speed !== Number(value)) {
            persistSpeed(speed);
        }
    }

    async function loadSettings() {
        try {
            const stored = await chrome.storage.local.get(["settings", "videoSpeed"]);
            settings = VSK.normaliseSettings(stored.settings);
            applyStoredSpeed(stored.videoSpeed);
        } catch (error) {
            console.warn("Video Speed Keys: could not load settings.", error);
        }
    }

    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("fullscreenchange", mountOverlay);
    window.addEventListener("pagehide", flushPendingSpeed);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
            flushPendingSpeed();
        }
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== "local" || !changes.settings) {
            return;
        }
        settings = VSK.normaliseSettings(changes.settings.newValue);
    });

    loadSettings();
})();
