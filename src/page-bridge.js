(() => {
    const SET_RATE_EVENT = "vsk:set-rate";
    const QUERY_EVENT = "vsk:query";
    const RATE_CHANGED_EVENT = "vsk:rate-changed";
    const SEEK_EVENT = "vsk:seek";
    const RATE_EPSILON = 0.001;
    const LIVE_EDGE_SECONDS = 10;
    const APPLIED_TTL_MS = 1500;
    const STICKY_MAX_ATTEMPTS = 8;
    const MANAGER_PROP_NAMES = ["playerManager", "player", "videoPlayer", "playerController"];

    const registry = globalThis.__vskSiteRegistry;
    const site = registry && typeof registry.siteForHostname === "function"
        ? registry.siteForHostname(location.hostname)
        : null;
    const siteId = site ? site.id : "";
    const isYouTube = siteId === "youtube";
    const isFloatplane = siteId === "floatplane";
    const stickyMs = site && Number.isFinite(site.stickyMs) && site.stickyMs > 0 ? site.stickyMs : 0;

    let desiredRate = null;
    let skippedForLive = false;
    let pendingApplied = null;
    let watchedPlayer = null;
    let managerWarned = false;
    let stickyUntil = 0;
    let stickyAttempts = 0;

    function root() {
        return document.documentElement;
    }

    function writeDataset(name, value) {
        const element = root();
        if (element.dataset[name] !== value) {
            element.dataset[name] = value;
        }
    }

    function scoreVideo(video) {
        if (!video || !video.isConnected) {
            return Number.NEGATIVE_INFINITY;
        }
        const rect = video.getBoundingClientRect();
        const area = rect.width > 0 && rect.height > 0 ? rect.width * rect.height : 0;
        let score = Math.log10(area + 1);
        if (!video.paused && !video.ended) {
            score += 4;
        }
        if (!video.muted) {
            score += 1;
        }
        if (video.readyState >= 2) {
            score += 0.5;
        }
        const fullscreen = document.fullscreenElement;
        if (fullscreen && (fullscreen === video || fullscreen.contains(video) || video.contains(fullscreen))) {
            score += 10;
        }
        return score;
    }

    function getVideo() {
        if (isYouTube) {
            const main = document.querySelector("video.html5-main-video");
            if (main) {
                return main;
            }
        }

        const videos = document.querySelectorAll("video");
        if (videos.length === 0) {
            return null;
        }
        if (videos.length === 1) {
            return videos[0];
        }

        let best = null;
        let bestScore = Number.NEGATIVE_INFINITY;
        for (const video of videos) {
            const score = scoreVideo(video);
            if (score > bestScore) {
                best = video;
                bestScore = score;
            }
        }
        return best;
    }

    function isLiveAtEdge(video) {
        if (!video || video.duration !== Number.POSITIVE_INFINITY) {
            return false;
        }
        const seekable = video.seekable;
        if (!seekable || seekable.length === 0) {
            return video.readyState > 0;
        }
        const edge = seekable.end(seekable.length - 1);
        return Number.isFinite(edge) && edge - video.currentTime <= LIVE_EDGE_SECONDS;
    }

    function isAdShowing() {
        if (!isYouTube) {
            return false;
        }
        const player = document.getElementById("movie_player");
        return Boolean(player && player.classList.contains("ad-showing"));
    }

    function getYouTubePlayer() {
        const player = document.getElementById("movie_player");
        return player && typeof player.setPlaybackRate === "function" ? player : null;
    }

    function supportsPlayerApi(value) {
        return Boolean(value) && (
            typeof value.setPlaybackRate === "function" ||
            typeof value.playbackRate === "function"
        );
    }

    function readFiber(value) {
        if (!value || typeof value !== "object") {
            return null;
        }
        const key = Object.keys(value).find((name) => (
            name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$")
        ));
        return key ? value[key] : null;
    }

    function managerFromProps(props) {
        if (!props || typeof props !== "object") {
            return null;
        }
        for (const name of MANAGER_PROP_NAMES) {
            const candidate = props[name];
            if (supportsPlayerApi(candidate)) {
                return candidate;
            }
        }
        return null;
    }

    function searchFiber(start, limit) {
        let fiber = start;
        for (let depth = 0; fiber && depth < limit; depth++) {
            const manager = managerFromProps(fiber.memoizedProps) || managerFromProps(fiber.pendingProps);
            if (manager) {
                return manager;
            }
            const stateNode = fiber.stateNode;
            if (stateNode && typeof stateNode === "object") {
                const stateManager = managerFromProps(stateNode.props);
                if (stateManager) {
                    return stateManager;
                }
            }
            fiber = fiber.return;
        }
        return null;
    }

    function getGlobalManager() {
        for (const candidate of [window.PLAYER, window.player, window.videoPlayer]) {
            if (supportsPlayerApi(candidate)) {
                return candidate;
            }
        }

        const videojs = window.videojs;
        if (videojs && typeof videojs.getPlayers === "function") {
            for (const candidate of Object.values(videojs.getPlayers())) {
                if (supportsPlayerApi(candidate)) {
                    return candidate;
                }
            }
        }

        return null;
    }

    function getFloatplaneManager(video) {
        if (!video) {
            return null;
        }

        let element = video;
        for (let depth = 0; element && depth < 6; depth++, element = element.parentElement) {
            const fiber = readFiber(element);
            if (!fiber) {
                continue;
            }
            const manager = searchFiber(fiber, 40);
            if (manager) {
                return manager;
            }
        }

        return getGlobalManager();
    }

    function applyManager(manager, rate) {
        if (typeof manager.setPlaybackRate === "function") {
            manager.setPlaybackRate(rate);
        } else {
            manager.playbackRate(rate);
        }
    }

    function setVideoRate(video, rate) {
        if (video && Math.abs(video.playbackRate - rate) > RATE_EPSILON) {
            video.playbackRate = rate;
        }
    }

    function applyYouTube(video, rate) {
        const player = getYouTubePlayer();
        if (player) {
            try {
                player.setPlaybackRate(rate);
            } catch (error) {
                console.error("Video Speed Keys: YouTube player rejected the speed.", error);
            }
        }
        setVideoRate(video, rate);
    }

    function applyFloatplane(video, rate) {
        const manager = getFloatplaneManager(video);
        if (manager) {
            try {
                applyManager(manager, rate);
            } catch (error) {
                if (!managerWarned) {
                    console.warn("Video Speed Keys: Floatplane's player API rejected the speed, using the video element instead.", error);
                    managerWarned = true;
                }
            }
        }
        setVideoRate(video, rate);
    }

    function applyGeneric(video, rate) {
        setVideoRate(video, rate);
    }

    function startStickyWindow() {
        if (stickyMs <= 0) {
            stickyUntil = 0;
            stickyAttempts = 0;
            return;
        }
        stickyUntil = Date.now() + stickyMs;
        stickyAttempts = 0;
    }

    function onPointerDown(event) {
        if (stickyUntil === 0) {
            return;
        }
        const target = event.target;
        if (target instanceof Element && target.closest("video")) {
            return;
        }
        // The user is interacting with the page, so stop reasserting our speed.
        // This lets a deliberate choice from the site's speed menu win.
        stickyUntil = 0;
        stickyAttempts = 0;
    }

    function applyRate(rate) {
        const video = getVideo();
        const live = isLiveAtEdge(video);
        if (!video || live || isAdShowing()) {
            skippedForLive = Boolean(video) && live;
            updateState();
            return;
        }
        skippedForLive = false;
        if (isYouTube) {
            applyYouTube(video, rate);
        } else if (isFloatplane) {
            applyFloatplane(video, rate);
        } else {
            applyGeneric(video, rate);
        }
        startStickyWindow();
        updateState();
    }

    function readRate(video) {
        if (video && Number.isFinite(video.playbackRate)) {
            return video.playbackRate;
        }
        return desiredRate;
    }

    function updateState() {
        const video = getVideo();
        const rate = video ? readRate(video) : null;
        writeDataset("vskAvailable", video ? "1" : "0");
        writeDataset("vskLive", isLiveAtEdge(video) ? "1" : "0");
        writeDataset("vskAd", isAdShowing() ? "1" : "0");
        if (video && Number.isFinite(rate) && rate > 0) {
            writeDataset("vskSpeed", String(rate));
        } else if (root().dataset.vskSpeed !== undefined) {
            delete root().dataset.vskSpeed;
        }
        ensureAdWatcher();
    }

    function markApplied(rate) {
        pendingApplied = { rate, at: Date.now() };
    }

    function consumeApplied(rate) {
        if (!pendingApplied) {
            return false;
        }
        if (Date.now() - pendingApplied.at > APPLIED_TTL_MS) {
            pendingApplied = null;
            return false;
        }
        if (Math.abs(pendingApplied.rate - rate) > RATE_EPSILON) {
            return false;
        }
        pendingApplied = null;
        return true;
    }

    function maybeReapply() {
        if (desiredRate === null) {
            return;
        }
        const video = getVideo();
        if (!video || !video.isConnected) {
            return;
        }
        if (isAdShowing()) {
            return;
        }
        if (isLiveAtEdge(video)) {
            skippedForLive = true;
            return;
        }
        if (Math.abs(video.playbackRate - desiredRate) <= RATE_EPSILON) {
            return;
        }
        markApplied(desiredRate);
        applyRate(desiredRate);
    }

    function ensureAdWatcher() {
        if (!isYouTube) {
            return;
        }
        const player = document.getElementById("movie_player");
        if (!player || player === watchedPlayer) {
            return;
        }
        watchedPlayer = player;
        let wasAd = player.classList.contains("ad-showing");
        const observer = new MutationObserver(() => {
            const showing = player.classList.contains("ad-showing");
            if (wasAd && !showing) {
                maybeReapply();
            }
            wasAd = showing;
        });
        observer.observe(player, { attributes: true, attributeFilter: ["class"] });
    }

    function handleSetRate() {
        const rate = Number(root().dataset.vskRate);
        if (!Number.isFinite(rate) || rate <= 0) {
            return;
        }
        desiredRate = rate;
        applyRate(rate);
    }

    function handleQuery() {
        updateState();
    }

    function handleSeekRequest() {
        const element = root();
        const delta = Number(element.dataset.vskSeek);
        delete element.dataset.vskSeek;
        if (!Number.isFinite(delta) || delta === 0) {
            return;
        }

        const video = getVideo();
        if (!video || isAdShowing()) {
            return;
        }

        const player = isYouTube ? getYouTubePlayer() : null;
        if (player && typeof player.seekBy === "function") {
            try {
                player.seekBy(delta);
                return;
            } catch (error) {
                // Fall back to the video element below.
            }
        }

        const duration = Number.isFinite(video.duration) ? video.duration : null;
        let target = video.currentTime + delta;
        if (target < 0) {
            target = 0;
        }
        if (duration !== null && target > duration) {
            target = duration;
        }
        video.currentTime = target;
    }

    function handleRateChange(event) {
        const video = event.target;
        if (!(video instanceof HTMLVideoElement)) {
            return;
        }
        const main = getVideo();
        if (!main || video !== main) {
            updateState();
            return;
        }
        const rate = video.playbackRate;
        if (!Number.isFinite(rate) || rate <= 0) {
            return;
        }
        if (isAdShowing() || isLiveAtEdge(video)) {
            updateState();
            return;
        }

        if (
            stickyMs > 0 &&
            desiredRate !== null &&
            Date.now() < stickyUntil &&
            stickyAttempts < STICKY_MAX_ATTEMPTS &&
            Math.abs(rate - desiredRate) > RATE_EPSILON
        ) {
            // Some players reset the rate right after it is set. Reapply briefly
            // before accepting the site's value as a deliberate change.
            stickyAttempts++;
            markApplied(desiredRate);
            setVideoRate(video, desiredRate);
            updateState();
            return;
        }

        desiredRate = rate;
        updateState();

        if (consumeApplied(rate)) {
            return;
        }
        document.dispatchEvent(new Event(RATE_CHANGED_EVENT));
    }

    function handleMediaEvent(event) {
        const video = event.target;
        if (!(video instanceof HTMLVideoElement)) {
            return;
        }
        if (event.type === "loadedmetadata") {
            maybeReapply();
        } else if (skippedForLive && !isLiveAtEdge(video)) {
            maybeReapply();
        }
        updateState();
    }

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener(SET_RATE_EVENT, handleSetRate);
    document.addEventListener(QUERY_EVENT, handleQuery);
    document.addEventListener(SEEK_EVENT, handleSeekRequest);
    document.addEventListener("ratechange", handleRateChange, true);
    document.addEventListener("loadedmetadata", handleMediaEvent, true);
    document.addEventListener("play", handleMediaEvent, true);
    document.addEventListener("seeked", handleMediaEvent, true);
})();
