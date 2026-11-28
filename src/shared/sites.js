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

    const SITES = [
        // The first host in each list is the key used to save that site's speed.
        // stickyMs briefly reasserts a speed that the site's own player resets.
        {
            id: "youtube",
            label: "YouTube",
            hosts: ["youtube.com"],
            shortcuts: YOUTUBE_SHORTCUTS
        },
        {
            id: "floatplane",
            label: "Floatplane",
            hosts: ["floatplane.com"],
            shortcuts: []
        },
        {
            id: "vimeo",
            label: "Vimeo",
            hosts: ["vimeo.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "twitch",
            label: "Twitch",
            hosts: ["twitch.tv"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "dailymotion",
            label: "Dailymotion",
            hosts: ["dailymotion.com", "dai.ly"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "netflix",
            label: "Netflix",
            hosts: ["netflix.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 3000
        },
        {
            id: "primevideo",
            label: "Prime Video",
            hosts: ["primevideo.com", ...AMAZON_HOSTS],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 2000
        },
        {
            id: "hulu",
            label: "Hulu",
            hosts: ["hulu.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "disneyplus",
            label: "Disney+",
            hosts: ["disneyplus.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "max",
            label: "Max",
            hosts: ["max.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "crunchyroll",
            label: "Crunchyroll",
            hosts: ["crunchyroll.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "appletv",
            label: "Apple TV+",
            hosts: ["tv.apple.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "peacock",
            label: "Peacock",
            hosts: ["peacocktv.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "paramountplus",
            label: "Paramount+",
            hosts: ["paramountplus.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "tubi",
            label: "Tubi",
            hosts: ["tubitv.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "plex",
            label: "Plex",
            hosts: ["plex.tv"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "facebook",
            label: "Facebook",
            hosts: ["facebook.com", "fb.watch"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "reddit",
            label: "Reddit",
            hosts: ["reddit.com", "redd.it"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "twitter",
            label: "Twitter",
            hosts: ["twitter.com", "x.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "bilibili",
            label: "Bilibili",
            hosts: ["bilibili.com", "b23.tv"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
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

    globalThis.__vskSiteRegistry = { SITES, siteForHostname };
})();
