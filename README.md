# Video Speed Keys

A Chrome extension for changing video playback speed with keyboard shortcuts on YouTube, Floatplane, and other sites that use an HTML5 video player. It remembers one speed across all sites and shows a small overlay whenever the speed changes.

![Video Speed Keys settings page](docs/screenshot.png)

## Features

- Speed up, slow down, and reset playback with rebindable shortcuts.
- Work on any site that uses an HTML5 video player, including self-hosted servers such as Jellyfin, Emby, and Plex.
- Choose a 0.1x, 0.25x, 0.5x, or 1x speed step, and set the minimum and maximum speed.
- Show the overlay in any corner for a configurable duration.
- Remember one speed across all sites.
- Show the overlay for speed changes made with the site's own controls too.
- Toggle the extension off for the current site from the toolbar popup, or manage exact hostnames in settings.
- Leave live streams alone while you are watching at the live point.
- Ignore camera streams, decorative looping background videos, small videos, and paused videos offscreen.
- Ignore shortcuts while typing in a text field or using interactive controls such as sliders and menus.
- Warn when a shortcut overlaps a known player shortcut.

## Supported sites

Video Speed Keys works on any website that uses an HTML5 `<video>` element. Some sites have extra handling:

- **YouTube** uses the player API, skips ads, and supports seeking shortcuts.
- **Floatplane** uses the player API.
- **Netflix** and **Prime Video** reassert the speed for longer after a change.

DRM-protected players may cap or ignore speed changes.

## Installation

Video Speed Keys requires Chrome 114 or later.

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this folder.
4. Click the extension icon to toggle the current site, or choose **Open settings** to configure it.

Reload any open tabs from before installing.

## Default shortcuts

| Action | Keys |
| --- | --- |
| Speed up | `+` or `=` |
| Speed down | `-` |
| Reset speed | `*` |
| Show speed | `z` |

Shortcuts can also use Ctrl, Alt, Shift, and Command. Escape cancels capture and can't be bound. Tab exits capture without being bound. Shortcuts are ignored while you are typing in a text field or using interactive controls such as sliders and menus.

## Settings

- **Minimum speed** and **maximum speed** set the allowed range. The defaults are 0.25x and 2x.
- **Speed step** sets how much each speed change moves. The choices are 0.1x, 0.25x (default), 0.5x, and 1x.
- **Overlay duration** controls how long the speed indicator stays on screen.
- **Overlay position** places the indicator in the top-right (default), top-left, bottom-right, or bottom-left corner.
- **Shortcuts** can be changed, added, or removed. Each action can have more than one key.
- **Disabled sites** lists exact hostnames where the extension is turned off. Use the toolbar popup to disable the current site or manage the list in settings.
- **Reset shortcuts** restores the default keys.
- **Restore settings** restores the speed, overlay, and shortcut defaults. Disabled sites are kept.

The same speed is used on every site, and a change applies to open tabs as well. Live streams that are playing at the live point are left alone, and shortcuts work again once you seek back into the stream. Some streaming players reset the speed themselves, so the extension briefly reapplies it after a change, unless you use the player's own controls in the meantime.

## Development

The manifest runs the content scripts in the top frame on all HTTP and HTTPS pages. Most sites use `DEFAULT_SITE` and `COMMON_PLAYER_SHORTCUTS` in `src/shared/sites.js`. Add an entry to `SITES` only for a site that needs its own player handling, shortcuts, or rate reassert window.

Install dependencies and the Playwright Chromium browser, then run the unit and browser tests:

```
npm install
npx playwright install chromium
npm test
```
