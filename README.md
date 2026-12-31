# Cally

A personal calculator, built because no existing one quite fit.

It works like a notepad: type on any line and the answer appears beside it. Everything is saved, and nothing needs the mouse.

## Status

The first version of the Windows app is built. It works offline. More features will be added bit by bit; ideas are at the end of the [spec](docs/spec.md).

## Use it

Build the installer as described below, then run `Cally_0.2.0_x64-setup.exe` from `src-tauri/target/release/bundle/nsis`. It installs for your account only and needs no administrator rights. Windows may warn about an unknown publisher, because the installer isn't signed.

- **Ctrl+Alt+C** shows or hides Cally from anywhere in Windows.
- **Alt+K** lists every function, unit, key, shortcut and setting.
- **Ctrl+S** saves the page as a Markdown file (`.md`) with its answers, and **Ctrl+O** opens one again. Cally also keeps every page by itself, so this is only for files you want to keep or share.
- Closing the window only hides it. **Ctrl+Q**, or Quit on the icon near the clock, ends it.

Your pages are in one file, `%APPDATA%\app.cally.desktop\cally.json`. Copy it to make a backup.

## Work on it

You need [Node.js](https://nodejs.org) 22.12 or newer, [Rust](https://rustup.rs) 1.95 or newer and the Visual Studio C++ build tools. Run `npm install` once, then:

| Command | What it does |
|---|---|
| `npm run app` | Opens the app and updates it as the code changes |
| `npm run app:build` | Builds the app and its installer |
| `npm start` | Opens Cally as a page in the browser, with its own separate pages |
| `npm test` | Tests the maths, numbers, units, typing and saving |
| `npm run test:browser` | Tests the page, using the Edge that comes with Windows |
| `npm run app:test` | Tests the built app. It runs beside a Cally you have open |

## How it is built

| Folder | Contents |
|---|---|
| `src/engine` | The maths: numbers, units, reading a line, key replacements. It knows nothing about the screen, and `npm run build` fails if that changes |
| `src/app` | The screen: editor, tabs, saving, feature list and the three looks |
| `src-tauri` | The Windows part: window, save file, global shortcut, icon near the clock, installer |
| `tests`, `e2e`, `e2e-app` | Tests for the engine and saving, the page in a browser, and the built app |

Numbers are exact fractions for as long as possible, then decimals with 50 digits. A result marked `≈` is rounded.

## Licences of what Cally uses

| Part | Used for | Licence |
|---|---|---|
| [decimal.js](https://github.com/MikeMcl/decimal.js) | Roots, logarithms and angles | MIT |
| [CodeMirror](https://codemirror.net) | The text editor | MIT |
| [Tauri](https://tauri.app) and its plugins | The Windows app | MIT or Apache 2.0 |
| [Inter](https://rsms.me/inter/), [Newsreader](https://github.com/productiontype/Newsreader), [JetBrains Mono](https://www.jetbrains.com/lp/mono/) | Fonts, bundled through Fontsource | SIL Open Font License 1.1 |

All of these allow use in a finished app, as long as their licence texts come with it.
