(() => {
    const VSK = globalThis.VSK;
    const key = VSK.DISABLED_SITES_KEY;

    const siteElement = document.getElementById("site");
    const statusElement = document.getElementById("status");
    const detailElement = document.getElementById("detail");
    const toggleButton = document.getElementById("toggleSite");
    const openSettingsButton = document.getElementById("openSettings");

    let currentHost = null;
    let disabledSites = [];

    function hostnameFromUrl(value) {
        if (typeof value !== "string") {
            return null;
        }
        try {
            const url = new URL(value);
            if (url.protocol !== "http:" && url.protocol !== "https:") {
                return null;
            }
            return VSK.normaliseHostname(url.hostname) || url.hostname.toLowerCase();
        } catch (error) {
            return null;
        }
    }

    function render() {
        if (!currentHost) {
            siteElement.hidden = true;
            statusElement.textContent = "This page is not supported.";
            detailElement.textContent = "Video Speed Keys runs on HTTP and HTTPS pages.";
            detailElement.hidden = false;
            toggleButton.hidden = true;
            return;
        }

        const disabled = disabledSites.includes(currentHost);
        siteElement.textContent = currentHost;
        siteElement.hidden = false;
        statusElement.textContent = disabled ? "Disabled on this site" : "Enabled on this site";
        detailElement.textContent = disabled
            ? "Shortcuts are ignored here until you enable it again."
            : "Use your shortcuts to change video speed.";
        detailElement.hidden = false;
        toggleButton.hidden = false;
        toggleButton.className = disabled ? "button primary" : "button danger";
        toggleButton.textContent = disabled ? `Enable on ${currentHost}` : `Disable on ${currentHost}`;
        toggleButton.setAttribute("aria-label", disabled ? `Enable on ${currentHost}` : `Disable on ${currentHost}`);
    }

    async function onToggleSite() {
        if (!currentHost) {
            return;
        }
        toggleButton.disabled = true;
        const next = disabledSites.includes(currentHost)
            ? disabledSites.filter((entry) => entry !== currentHost)
            : [...disabledSites, currentHost].sort();
        try {
            await chrome.storage.local.set({ [key]: next });
            disabledSites = next;
            render();
        } catch (error) {
            statusElement.textContent = "Could not save. Try again.";
            console.warn("Video Speed Keys: could not save the site state.", error);
        } finally {
            toggleButton.disabled = false;
        }
    }

    async function init() {
        openSettingsButton.addEventListener("click", () => {
            chrome.runtime.openOptionsPage();
            window.close();
        });
        toggleButton.addEventListener("click", onToggleSite);

        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            const stored = await chrome.storage.local.get(key);
            disabledSites = VSK.normaliseDisabledSites(stored[key]);
            currentHost = tab ? hostnameFromUrl(tab.url || tab.pendingUrl) : null;
            render();
        } catch (error) {
            currentHost = null;
            render();
            console.warn("Video Speed Keys: could not read the active tab.", error);
        }

        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName !== "local" || !changes[key]) {
                return;
            }
            disabledSites = VSK.normaliseDisabledSites(changes[key].newValue);
            render();
        });
    }

    init();
})();
