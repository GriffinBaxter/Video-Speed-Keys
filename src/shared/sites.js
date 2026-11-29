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
        // matches overrides hosts when the player only lives on some paths.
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
            shortcuts: COMMON_PLAYER_SHORTCUTS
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
            matches: [
                "*://*.primevideo.com/*",
                ...AMAZON_HOSTS.map((host) => `*://*.${host}/gp/video*`)
            ],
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
        },
        {
            id: "pluto",
            label: "Pluto TV",
            hosts: ["pluto.tv"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "roku",
            label: "Roku Channel",
            hosts: ["therokuchannel.roku.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "nebula",
            label: "Nebula",
            hosts: ["nebula.tv"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "dropout",
            label: "Dropout",
            hosts: ["dropout.tv"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "mubi",
            label: "MUBI",
            hosts: ["mubi.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "shudder",
            label: "Shudder",
            hosts: ["shudder.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "hidive",
            label: "HiDive",
            hosts: ["hidive.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "rumble",
            label: "Rumble",
            hosts: ["rumble.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "odysee",
            label: "Odysee",
            hosts: ["odysee.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "archive",
            label: "Internet Archive",
            hosts: ["archive.org"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "udemy",
            label: "Udemy",
            hosts: ["udemy.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "coursera",
            label: "Coursera",
            hosts: ["coursera.org"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "edx",
            label: "edX",
            hosts: ["edx.org"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "linkedinlearning",
            label: "LinkedIn Learning",
            hosts: ["linkedin.com"],
            matches: ["*://*.linkedin.com/learning*"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "skillshare",
            label: "Skillshare",
            hosts: ["skillshare.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "loom",
            label: "Loom",
            hosts: ["loom.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 750
        },
        {
            id: "tvnz",
            label: "TVNZ+",
            hosts: ["tvnz.co.nz"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "threenow",
            label: "ThreeNow",
            hosts: ["threenow.co.nz"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "neon",
            label: "Neon",
            hosts: ["neontv.co.nz"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "stan",
            label: "Stan",
            hosts: ["stan.com.au"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "binge",
            label: "Binge",
            hosts: ["binge.com.au"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "tenplay",
            label: "10 Play",
            hosts: ["10play.com.au"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "9now",
            label: "9Now",
            hosts: ["9now.com.au"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "7plus",
            label: "7plus",
            hosts: ["7plus.com.au"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "abciview",
            label: "ABC iview",
            hosts: ["abc.net.au"],
            matches: ["*://*.abc.net.au/iview*", "*://*.iview.abc.net.au/*"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "sbsondemand",
            label: "SBS On Demand",
            hosts: ["sbs.com.au"],
            matches: ["*://*.sbs.com.au/ondemand*"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "bbciplayer",
            label: "BBC iPlayer",
            hosts: ["bbc.co.uk"],
            matches: ["*://*.bbc.co.uk/iplayer*"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "itvx",
            label: "ITVX",
            hosts: ["itv.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "channel4",
            label: "Channel 4",
            hosts: ["channel4.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "my5",
            label: "My5",
            hosts: ["channel5.com", "my5.tv"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "now",
            label: "NOW",
            hosts: ["nowtv.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "crave",
            label: "Crave",
            hosts: ["crave.ca"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "cbcgem",
            label: "CBC Gem",
            hosts: ["gem.cbc.ca"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "hotstar",
            label: "Hotstar",
            hosts: ["hotstar.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "sonyliv",
            label: "SonyLIV",
            hosts: ["sonyliv.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "zee5",
            label: "ZEE5",
            hosts: ["zee5.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "iqiyi",
            label: "iQIYI",
            hosts: ["iq.com", "iqiyi.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "viu",
            label: "Viu",
            hosts: ["viu.com"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
        },
        {
            id: "abema",
            label: "Abema",
            hosts: ["abema.tv"],
            shortcuts: COMMON_PLAYER_SHORTCUTS,
            stickyMs: 1500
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
