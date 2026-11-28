(() => {
    const SET_RATE_EVENT = "vsk:set-rate";
    const QUERY_EVENT = "vsk:query";
    const RATE_EPSILON = 0.001;

    const host = location.hostname;
    const isYouTube = host === "youtube.com" || host.endsWith(".youtube.com");
    const isFloatplane = host === "floatplane.com" || host.endsWith(".floatplane.com");

    let desiredRate = null;
    let activeVideo = null;

    function root() {
        return document.documentElement;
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

    function getFloatplaneManager() {
        const video = getVideo();
        if (!video) {
            return null;
        }

        const fiberKey = Object.keys(video).find((key) => key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$"));
        let fiber = fiberKey ? video[fiberKey] : null;

        for (let depth = 0; fiber && depth < 30; depth++) {
            const props = fiber.memoizedProps;
            if (props && typeof props === "object" && supportsPlayerApi(props.playerManager)) {
                return props.playerManager;
            }
            fiber = fiber.return;
        }

        const legacy = window.PLAYER;
        if (supportsPlayerApi(legacy)) {
            return legacy;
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
                console.error("Video Speed Keys: Floatplane player rejected the speed.", error);
            }
        }
        setVideoRate(getVideo(), rate);
    }

    function applyRate(rate) {
        if (isYouTube) {
            applyYouTube(rate);
        } else if (isFloatplane) {
            applyFloatplane(rate);
        } else {
            setVideoRate(getVideo(), rate);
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
        const rate = readRate();
        const available = video ? "1" : "0";
        if (root().dataset.vskAvailable !== available) {
            root().dataset.vskAvailable = available;
        }
        if (video && Number.isFinite(rate)) {
            const speed = String(rate);
            if (root().dataset.vskSpeed !== speed) {
                root().dataset.vskSpeed = speed;
            }
        } else if (root().dataset.vskSpeed !== undefined) {
            delete root().dataset.vskSpeed;
        }
    }

    function handleSetRate() {
        const rate = Number(root().dataset.vskRate);
        if (!Number.isFinite(rate) || rate <= 0) {
            return;
        }
        desiredRate = rate;
        applyRate(rate);
    }

    function handleMediaEvent(event) {
        const video = event.target;
        if (!(video instanceof HTMLVideoElement)) {
            return;
        }

        if (desiredRate === null) {
            activeVideo = video;
            updateState();
            return;
        }

        if (event.type === "loadedmetadata" || video !== activeVideo) {
            activeVideo = video;
            applyRate(desiredRate);
            return;
        }

        updateState();
    }

    document.addEventListener(SET_RATE_EVENT, handleSetRate);
    document.addEventListener(QUERY_EVENT, updateState);
    document.addEventListener("loadedmetadata", handleMediaEvent, true);
    document.addEventListener("play", handleMediaEvent, true);
})();
