# Video Speed Keys

A Chrome extension for changing video playback speed with keyboard shortcuts on YouTube, Floatplane, and other popular video sites. It remembers one speed across all supported sites and shows a small overlay whenever the speed changes.

![Video Speed Keys settings page](docs/screenshot.png)

## Features

- Speed up, slow down, and reset playback with rebindable shortcuts.
- Set the minimum and maximum speed. Each change moves by 0.25x.
- Remember one speed across all supported sites.
- Show the overlay for speed changes made with the site's own controls too.
- Leave live streams alone while you are watching at the live point.
- Warn when a shortcut overlaps a known player shortcut.

## Supported sites

<details>
<summary>Show all supported sites</summary>

- 7plus
- 9Now
- 10 Play
- ABC iview
- Abema
- Apple TV+
- BBC iPlayer
- Bilibili
- Binge
- CBC Gem
- Channel 4
- Coursera
- Crave
- Crunchyroll
- Dailymotion
- Disney+
- Dropout
- edX
- Facebook
- Floatplane
- HiDive
- Hotstar
- Hulu
- Internet Archive
- iQIYI
- ITVX
- LinkedIn Learning
- Loom
- Max
- MUBI
- My5
- Nebula
- Neon
- Netflix
- NOW
- Odysee
- Paramount+
- Peacock
- Plex
- Pluto TV
- Prime Video
- Reddit
- Roku Channel
- Rumble
- SBS On Demand
- Shudder
- Skillshare
- SonyLIV
- Stan
- ThreeNow
- Tubi
- TVNZ+
- Twitch
- Twitter
- Udemy
- Vimeo
- Viu
- YouTube
- ZEE5

</details>

## Installation

Video Speed Keys requires Chrome 111 or later.

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this folder.
4. Click the extension icon to configure it.

Reload any open tabs on supported sites that were open before installing.

## Default shortcuts

| Action | Keys |
| --- | --- |
| Speed up | `+` or `=` |
| Speed down | `-` |
| Reset speed | `*` |
| Show speed | `z` |

Shortcuts can also use Ctrl, Alt, Shift, and Command. Escape cancels capture and can't be bound. Shortcuts are ignored while you are typing in a text field.

## Settings

- **Minimum speed** and **maximum speed** set the allowed range. The defaults are 0.25x and 2x.
- **Overlay duration** controls how long the speed indicator stays on screen.
- **Shortcuts** can be changed, added, or removed. Each action can have more than one key.
- **Reset shortcuts** restores the default keys.
- **Restore defaults** restores everything.

The same speed is used on every supported site, and a change applies to open tabs as well. Live streams that are playing at the live point are left alone, and shortcuts work again once you seek back into the stream. Some streaming players reset the speed themselves, so the extension briefly reapplies it after a change, unless you use the player's own controls in the meantime.

## Development

Add or change sites in `src/shared/sites.js`. The manifest's content script matches are generated from that file, so run:

```
node scripts/sync-site-matches.js
```

`node scripts/sync-site-matches.js --check` verifies the manifest is in sync, and CI runs the same check.
