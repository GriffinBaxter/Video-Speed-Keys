(() => {
    const VSK = globalThis.VSK;
    const SET_RATE_EVENT = "vsk:set-rate";
    const QUERY_EVENT = "vsk:query";
    const RATE_CHANGED_EVENT = "vsk:rate-changed";
    const SEEK_EVENT = "vsk:seek";
    const DISABLE_EVENT = "vsk:disable";
    const SAVE_DELAY_MS = 250;
    const EXPECTED_TTL_MS = 2000;
    const SPEED_KEY = "videoSpeed";
    const DISABLED_SITES_KEY = VSK.DISABLED_SITES_KEY;
    const SEEK_DELTAS = {
        ArrowLeft: -5,
        ArrowRight: 5,
        j: -10,
        l: 10
    };
    const OVERLAY_EDGE = "20px";
    const OVERLAY_OFFSETS = {
        "top-right": { top: OVERLAY_EDGE, right: OVERLAY_EDGE, bottom: "auto", left: "auto" },
        "top-left": { top: OVERLAY_EDGE, right: "auto", bottom: "auto", left: OVERLAY_EDGE },
        "bottom-right": { top: "auto", right: OVERLAY_EDGE, bottom: OVERLAY_EDGE, left: "auto" },
        "bottom-left": { top: "auto", right: "auto", bottom: OVERLAY_EDGE, left: OVERLAY_EDGE }
    };

    // Chrome de-duplicates content script files across worlds, so sites.js only
    // runs in the page bridge's world. Detect YouTube from the hostname instead.
    const isYouTube = /(^|\.)youtube\.com$/i.test(location.hostname);
    const hostname = VSK.normaliseHostname(location.hostname) || location.hostname.toLowerCase();

    let settings = VSK.normaliseSettings(null);
    let disabledSites = [];
    let siteDisabled = false;
    let pendingSpeed = null;
    let saveTimer = 0;
    let hideTimer = 0;
    let overlayHost = null;
    let overlayPill = null;
    let mountedFullscreenElement;
    let sharedSpeed = null;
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
        sharedSpeed = rate;
        if (!contextAvailable()) {
            return;
        }
        persistQueue = persistQueue
            .then(() => chrome.storage.local.set({ [SPEED_KEY]: rate }))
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

    function applyHostStyles() {
        const styles = {
            position: "fixed",
            inset: "auto",
            margin: "0",
            padding: "0",
            border: "0",
            background: "transparent",
            overflow: "visible",
            width: "auto",
            height: "auto",
            "min-width": "0",
            "min-height": "0",
            "max-width": "none",
            "max-height": "none",
            "z-index": "2147483647",
            "pointer-events": "none",
            "box-sizing": "content-box",
            contain: "none",
            opacity: "1",
            visibility: "visible"
        };
        for (const [property, value] of Object.entries(styles)) {
            overlayHost.style.setProperty(property, value, "important");
        }
    }

    function applyOverlayPosition() {
        if (!overlayHost) {
            return;
        }
        const position = VSK.OVERLAY_POSITIONS.includes(settings.overlayPosition)
            ? settings.overlayPosition
            : "top-right";
        overlayHost.dataset.position = position;
        const offsets = OVERLAY_OFFSETS[position];
        for (const [property, value] of Object.entries(offsets)) {
            overlayHost.style.setProperty(property, value, "important");
        }
    }

    function refreshPopover(force) {
        if (!overlayHost || !overlayHost.isConnected) {
            return;
        }
        const open = overlayHost.matches(":popover-open");
        if (open && !force) {
            return;
        }
        if (open) {
            overlayHost.hidePopover();
        }
        overlayHost.showPopover();
    }

    function ensureOverlay() {
        if (overlayHost && overlayHost.isConnected) {
            return;
        }

        overlayHost = document.createElement("div");
        overlayHost.id = "video-speed-keys-overlay";
        overlayHost.setAttribute("popover", "manual");
        const shadow = overlayHost.attachShadow({ mode: "closed" });
        const style = document.createElement("style");
        style.textContent = `
            :host {
                all: initial;
                font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
            }
            :host(:not(:popover-open)) {
                display: none !important;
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
        applyHostStyles();
        applyOverlayPosition();
        shadow.append(style, overlayPill);
        mountOverlay();
    }

    function mountOverlay() {
        if (!overlayHost) {
            return;
        }
        const target = document.body || document.documentElement;
        const moved = overlayHost.parentNode !== target;
        if (moved) {
            target.append(overlayHost);
        }
        const fullscreenElement = document.fullscreenElement;
        const fullscreenChanged = fullscreenElement !== mountedFullscreenElement;
        mountedFullscreenElement = fullscreenElement;
        refreshPopover(moved || fullscreenChanged);
    }

    function hideOverlay() {
        if (!overlayHost) {
            return;
        }
        clearTimeout(hideTimer);
        overlayHost.classList.remove("visible");
    }

    function showOverlay(rate) {
        ensureOverlay();
        mountOverlay();
        applyOverlayPosition();
        overlayPill.textContent = VSK.formatRate(rate);
        overlayHost.classList.add("visible");
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            overlayHost.classList.remove("visible");
        }, settings.overlayDurationMs);
    }

    function setDisabledSites(value) {
        disabledSites = VSK.normaliseDisabledSites(value);
        const nextDisabled = disabledSites.includes(hostname);
        if (nextDisabled === siteDisabled) {
            return;
        }
        siteDisabled = nextDisabled;
        if (siteDisabled) {
            hideOverlay();
            document.dispatchEvent(new Event(DISABLE_EVENT));
        } else if (sharedSpeed !== null) {
            applySharedSpeed(sharedSpeed, false);
        }
    }

    function isInteractiveTarget(target) {
        if (!target || target.nodeType !== Node.ELEMENT_NODE || typeof target.closest !== "function") {
            return false;
        }
        // The seek bar is a slider too, but arrow keys there should still seek.
        if (target.closest(".ytp-progress-bar")) {
            return false;
        }
        return target.closest(
            'input, textarea, select, [contenteditable]:not([contenteditable="false"]), ' +
            '[role="slider"], [role="menu"], [role="menubar"], [role="menuitem"], ' +
            '[role="listbox"], [role="option"], [role="textbox"], [role="spinbutton"], ' +
            '[role="tablist"], [role="tab"], [role="combobox"]'
        ) !== null;
    }

    function handleSeekKey(event, target) {
        if (!isYouTube || event.ctrlKey || event.altKey || event.metaKey) {
            return;
        }
        const key = VSK.normaliseEventKey(event.key);
        if (!Object.prototype.hasOwnProperty.call(SEEK_DELTAS, key) || isInteractiveTarget(target)) {
            return;
        }
        const delta = SEEK_DELTAS[key];

        const player = queryPlayer();
        if (!player.available || player.ad || player.speed === null) {
            return;
        }
        // YouTube scales its seek distance with the playback rate, so take over
        // the seek keys while a non-normal speed is active.
        if (Math.abs(player.speed - 1) < 0.001) {
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();
        document.documentElement.dataset.vskSeek = String(delta);
        document.dispatchEvent(new Event(SEEK_EVENT));
    }

    function onKeyDown(event) {
        if (event.defaultPrevented || event.isComposing || siteDisabled) {
            return;
        }

        const target = typeof event.composedPath === "function" ? event.composedPath()[0] : event.target;
        if (VSK.isEditableTarget(target) || isInteractiveTarget(target)) {
            return;
        }

        const action = VSK.actionForEvent(event, settings.bindings);
        if (!action) {
            handleSeekKey(event, target);
            return;
        }

        userInteracted = true;

        const player = queryPlayer();
        if (!player.available) {
            return;
        }

        if (action === "overlay") {
            event.preventDefault();
            event.stopImmediatePropagation();
            showOverlay(player.speed ?? VSK.resetRate(settings));
            return;
        }

        if (player.live || player.ad) {
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();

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
        if (siteDisabled) {
            return;
        }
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

    function applySharedSpeed(value, announce) {
        const speed = VSK.clampSpeed(value, settings);
        if (speed === null) {
            return;
        }
        sharedSpeed = speed;
        if (siteDisabled) {
            return;
        }

        const player = queryPlayer();
        const active = player.available && !player.live && !player.ad && player.speed !== null;
        if (active && Math.abs(player.speed - speed) < 0.001) {
            return;
        }

        const applied = setPlayerRate(speed);
        if (active && announce) {
            showOverlay(applied);
        }
    }

    function onSettingsChanged(value) {
        settings = VSK.normaliseSettings(value);
        applyOverlayPosition();
        if (siteDisabled) {
            return;
        }

        const player = queryPlayer();
        const active = player.available && !player.live && !player.ad && player.speed !== null;
        const speed = active ? player.speed : sharedSpeed;
        if (speed === null) {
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

    async function loadSettings() {
        if (!contextAvailable()) {
            return;
        }
        try {
            const stored = await chrome.storage.local.get(["settings", SPEED_KEY, DISABLED_SITES_KEY]);
            settings = VSK.normaliseSettings(stored.settings);
            disabledSites = VSK.normaliseDisabledSites(stored[DISABLED_SITES_KEY]);
            siteDisabled = disabledSites.includes(hostname);

            const speed = VSK.clampSpeed(stored[SPEED_KEY], settings);
            if (speed === null) {
                return;
            }
            sharedSpeed = speed;
            if (speed !== Number(stored[SPEED_KEY])) {
                persistSpeed(speed);
            }
            if (!userInteracted && !siteDisabled) {
                applySharedSpeed(speed, false);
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
                if (areaName !== "local") {
                    return;
                }
                if (changes[DISABLED_SITES_KEY]) {
                    setDisabledSites(changes[DISABLED_SITES_KEY].newValue);
                }
                if (changes.settings) {
                    onSettingsChanged(changes.settings.newValue);
                }
                if (changes[SPEED_KEY]) {
                    applySharedSpeed(changes[SPEED_KEY].newValue, true);
                }
            });
        } catch (error) {
            console.warn("Video Speed Keys: settings updates are unavailable until this page is reloaded.");
        }
    }

    loadSettings();
})();
