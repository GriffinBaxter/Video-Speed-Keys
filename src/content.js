(() => {
    const VSK = globalThis.VSK;
    const SET_RATE_EVENT = "vsk:set-rate";
    const QUERY_EVENT = "vsk:query";
    const RATE_CHANGED_EVENT = "vsk:rate-changed";
    const SAVE_DELAY_MS = 250;
    const EXPECTED_TTL_MS = 2000;

    let settings = VSK.normaliseSettings(null);
    let pendingSpeed = null;
    let saveTimer = 0;
    let hideTimer = 0;
    let overlayHost = null;
    let overlayPill = null;
    let savedSpeeds = {};
    let userInteracted = false;
    let expectedRates = [];
    let persistQueue = Promise.resolve();

    function contextAvailable() {
        try {
            return Boolean(chrome && chrome.runtime && chrome.runtime.id);
        } catch (error) {
            return false;
        }
    }

    function queryPlayer() {
        document.dispatchEvent(new Event(QUERY_EVENT));
        const root = document.documentElement;
        const speed = Number(root.dataset.vskSpeed);
        return {
            available: root.dataset.vskAvailable === "1",
            live: root.dataset.vskLive === "1",
            ad: root.dataset.vskAd === "1",
            speed: Number.isFinite(speed) && speed > 0 ? speed : null
        };
    }

    function expectRate(rate) {
        expectedRates.push({ rate, at: Date.now() });
        if (expectedRates.length > 10) {
            expectedRates.shift();
        }
    }

    function consumeExpectedRate(rate) {
        const now = Date.now();
        expectedRates = expectedRates.filter((entry) => now - entry.at <= EXPECTED_TTL_MS);
        const index = expectedRates.findIndex((entry) => Math.abs(entry.rate - rate) < 0.001);
        if (index === -1) {
            return false;
        }
        expectedRates.splice(0, index + 1);
        return true;
    }

    function setPlayerRate(rate) {
        const root = document.documentElement;
        const value = String(rate);
        if (root.dataset.vskRate !== value) {
            root.dataset.vskRate = value;
        }
        expectRate(rate);
        document.dispatchEvent(new Event(SET_RATE_EVENT));
        const applied = Number(root.dataset.vskSpeed);
        if (Number.isFinite(applied) && applied > 0) {
            if (Math.abs(applied - rate) > 0.001) {
                expectRate(applied);
            }
            return applied;
        }
        return rate;
    }

    function persistSpeed(rate) {
        if (!contextAvailable()) {
            return;
        }
        const key = VSK.siteKey(location.hostname);
        savedSpeeds = { ...savedSpeeds, [key]: rate };
        persistQueue = persistQueue
            .then(async () => {
                const stored = await chrome.storage.local.get("siteSpeeds");
                const speeds = VSK.normaliseSiteSpeeds(stored.siteSpeeds);
                speeds[key] = rate;
                savedSpeeds = speeds;
                await chrome.storage.local.set({ siteSpeeds: speeds });
            })
            .catch(() => {
                console.warn("Video Speed Keys: could not save the playback speed.");
            });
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

        userInteracted = true;

        const player = queryPlayer();
        if (!player.available) {
            return;
        }

        if (action === "overlay") {
            event.preventDefault();
            showOverlay(player.speed ?? VSK.resetRate(settings));
            return;
        }

        if (player.live || player.ad) {
            return;
        }

        event.preventDefault();

        const current = player.speed ?? VSK.resetRate(settings);
        let next = current;
        if (action === "speedUp") {
            next = VSK.stepRate(current, 1, settings);
        } else if (action === "speedDown") {
            next = VSK.stepRate(current, -1, settings);
        } else if (action === "reset") {
            next = VSK.resetRate(settings);
        }

        const applied = setPlayerRate(next);
        showOverlay(applied);
        saveSpeed(applied);
    }

    function onRateChanged() {
        const root = document.documentElement;
        if (root.dataset.vskAvailable !== "1" || root.dataset.vskLive === "1" || root.dataset.vskAd === "1") {
            return;
        }
        const rate = Number(root.dataset.vskSpeed);
        if (!Number.isFinite(rate) || rate <= 0) {
            return;
        }
        if (consumeExpectedRate(rate)) {
            return;
        }
        showOverlay(rate);
        saveSpeed(rate);
    }

    function onSettingsChanged(value) {
        settings = VSK.normaliseSettings(value);

        const player = queryPlayer();
        const active = player.available && !player.live && !player.ad && player.speed !== null;
        const speed = active ? player.speed : savedSpeeds[VSK.siteKey(location.hostname)];
        if (speed === undefined || speed === null) {
            return;
        }

        const clamped = VSK.clampSpeed(speed, settings);
        if (clamped === null) {
            return;
        }
        if (active && Math.abs(clamped - speed) < 0.001) {
            return;
        }

        const applied = setPlayerRate(clamped);
        if (active) {
            showOverlay(applied);
            saveSpeed(applied);
        } else if (Math.abs(clamped - speed) >= 0.001) {
            saveSpeed(clamped);
        }
    }

    function applyStoredSpeed(value) {
        if (value === undefined || value === null) {
            return;
        }
        const speed = VSK.clampSpeed(value, settings);
        if (speed === null) {
            return;
        }
        if (speed !== Number(value)) {
            persistSpeed(speed);
        }
        setPlayerRate(speed);
    }

    async function loadSettings() {
        if (!contextAvailable()) {
            return;
        }
        try {
            const stored = await chrome.storage.local.get(["settings", "siteSpeeds", "videoSpeed"]);
            settings = VSK.normaliseSettings(stored.settings);
            savedSpeeds = VSK.normaliseSiteSpeeds(stored.siteSpeeds);

            const key = VSK.siteKey(location.hostname);
            let speed = savedSpeeds[key];
            if (speed === undefined) {
                const legacy = VSK.clampSpeed(stored.videoSpeed, settings);
                if (legacy !== null) {
                    speed = legacy;
                    persistSpeed(legacy);
                }
            }
            if (!userInteracted && speed !== undefined) {
                applyStoredSpeed(speed);
            }
        } catch (error) {
            console.warn("Video Speed Keys: could not load settings.", error);
        }
    }

    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("fullscreenchange", mountOverlay);
    document.addEventListener(RATE_CHANGED_EVENT, onRateChanged);
    window.addEventListener("pagehide", flushPendingSpeed);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
            flushPendingSpeed();
        }
    });

    if (contextAvailable()) {
        try {
            chrome.storage.onChanged.addListener((changes, areaName) => {
                if (areaName !== "local" || !changes.settings) {
                    return;
                }
                onSettingsChanged(changes.settings.newValue);
            });
        } catch (error) {
            console.warn("Video Speed Keys: settings updates are unavailable until this page is reloaded.");
        }
    }

    loadSettings();
})();
