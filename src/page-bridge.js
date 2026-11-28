(() => {
    const SET_RATE_EVENT = "vsk:set-rate";
    const QUERY_EVENT = "vsk:query";
    const RATE_CHANGED_EVENT = "vsk:rate-changed";
    const RATE_EPSILON = 0.001;
    const LIVE_EDGE_SECONDS = 10;
    const APPLIED_TTL_MS = 1500;
    const MANAGER_PROP_NAMES = ["playerManager", "player", "videoPlayer", "playerController"];

    const host = location.hostname;
    const isYouTube = host === "youtube.com" || host.endsWith(".youtube.com");
    const isFloatplane = host === "floatplane.com" || host.endsWith(".floatplane.com");

    let desiredRate = null;
    let skippedForLive = false;
    let pendingApplied = null;
    let watchedPlayer = null;
    let floatplaneWarned = false;

    function root() {
        return document.documentElement;
    }

    function writeDataset(name, value) {
        const element = root();
        if (element.dataset[name] !== value) {
            element.dataset[name] = value;
        }
    }

    function getVideo() {
        if (isYouTube) {
            const main = document.querySelector("video.html5-main-video");
            if (main) {
                return main;
            }
        }
        return document.querySelector("video");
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

    function getFloatplaneManager() {
        const video = getVideo();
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

    function applyYouTube(rate) {
        const video = getVideo();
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

    function applyFloatplane(rate) {
        const manager = getFloatplaneManager();
        if (manager) {
            try {
                applyManager(manager, rate);
            } catch (error) {
                if (!floatplaneWarned) {
                    console.warn("Video Speed Keys: Floatplane's player API rejected the speed, using the video element instead.", error);
                    floatplaneWarned = true;
                }
            }
        }
        setVideoRate(getVideo(), rate);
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
            applyYouTube(rate);
        } else if (isFloatplane) {
            applyFloatplane(rate);
        } else {
            setVideoRate(video, rate);
        }
        updateState();
    }

    function readRate() {
        const video = getVideo();
        if (video && Number.isFinite(video.playbackRate)) {
            return video.playbackRate;
        }
        return desiredRate;
    }

    function updateState() {
        const video = getVideo();
        const rate = video ? readRate() : null;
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

    document.addEventListener(SET_RATE_EVENT, handleSetRate);
    document.addEventListener(QUERY_EVENT, handleQuery);
    document.addEventListener("ratechange", handleRateChange, true);
    document.addEventListener("loadedmetadata", handleMediaEvent, true);
    document.addEventListener("play", handleMediaEvent, true);
    document.addEventListener("seeked", handleMediaEvent, true);
})();
