(() => {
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

    const COMMON_PLAYER_SHORTCUTS = [
        { key: "Space", description: "play or pause" },
        { key: "ArrowLeft", description: "back a few seconds" },
        { key: "ArrowRight", description: "forward a few seconds" },
        { key: "ArrowUp", description: "volume up" },
        { key: "ArrowDown", description: "volume down" },
        { key: "f", description: "full screen" },
        { key: "m", description: "mute" }
    ];

    const AMAZON_HOSTS = [
        "amazon.com",
        "amazon.co.uk",
        "amazon.com.au",
        "amazon.ca",
        "amazon.de",
        "amazon.fr",
        "amazon.it",
        "amazon.es",
        "amazon.co.jp",
        "amazon.in"
    ];

    // Defaults for every site that does not need its own override.
    const DEFAULT_SITE = {
        id: "default",
        label: "most video sites",
        shortcuts: COMMON_PLAYER_SHORTCUTS,
        stickyMs: 1500
    };

    // Overrides for sites that need their own player handling, shortcuts, or
    // rate reassert window. Everything else uses DEFAULT_SITE.
    const SITES = [
        {
            id: "youtube",
            label: "YouTube",
            hosts: ["youtube.com"],
            shortcuts: YOUTUBE_SHORTCUTS,
            stickyMs: 0
        },
        {
            id: "floatplane",
            label: "Floatplane",
            hosts: ["floatplane.com"],
            stickyMs: 0
        },
        {
            id: "netflix",
            label: "Netflix",
            hosts: ["netflix.com"],
            stickyMs: 3000
        },
        {
            id: "primevideo",
            label: "Prime Video",
            hosts: ["primevideo.com", ...AMAZON_HOSTS],
            stickyMs: 2000
        }
    ];

    function hostMatches(hostname, host) {
        return hostname === host || hostname.endsWith(`.${host}`);
    }

    function siteForHostname(hostname) {
        if (typeof hostname !== "string") {
            return null;
        }
        const host = hostname.trim().toLowerCase();
        for (const site of SITES) {
            if (site.hosts.some((entry) => hostMatches(host, entry))) {
                return site;
            }
        }
        return null;
    }

    globalThis.__vskSiteRegistry = { SITES, DEFAULT_SITE, siteForHostname };
})();
