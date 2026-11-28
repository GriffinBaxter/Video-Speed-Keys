# Video Speed Keys

A Chrome extension for changing video playback speed with keyboard shortcuts on YouTube and Floatplane. It remembers your last speed and shows a small overlay whenever the speed changes.

## Features

- Speed up, slow down, and reset playback with rebindable shortcuts.
- Set the minimum and maximum speed, plus the step size.
- Remember your speed across videos and tabs.

## Supported sites

- YouTube
- Floatplane

## Installation

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this folder.
4. Click the extension icon to configure it.

Reload any YouTube or Floatplane tabs that were open before installing.

## Default shortcuts

| Action | Keys |
| --- | --- |
| Speed up | `+` or `=` |
| Speed down | `-` |
| Reset speed | `*` |
| Show speed | `z` |

Shortcuts are ignored while you are typing in a text field.

## Settings

- **Minimum speed** and **maximum speed** set the allowed range. The defaults are 0.25x and 2x.
- **Step size** controls how far each shortcut moves the speed. The default is 0.25x.
- **Overlay duration** controls how long the speed indicator stays on screen.
- **Shortcuts** can be changed, added, or removed. Each action can have more than one key.
- **Reset shortcuts** restores the default keys.
- **Restore defaults** restores everything.
