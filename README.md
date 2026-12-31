# Cally

A notepad that does the maths, for Windows. Type on any line and the answer appears beside it.

![Cally with calculations on the left and their answers on the right](docs/images/paper.png)

- **Nothing gets lost.** Every page is saved as you type, and closed pages can be reopened.
- **Made for the keyboard.** Type `sqrt` or press `\` for √. You rarely need Shift, and never the mouse.
- **Knows units.** `72 km/h to m/s` and `12 V / 4.7 kohm` just work.
- **Private.** No account, no telemetry, no internet needed. Your pages stay on your computer.

## Install

Download the newest `Cally_…-setup.exe` from [Releases](https://github.com/PNoile/Cally/releases) and run it. It needs Windows 10 or 11 and no administrator rights.

The installer isn't signed yet, so Windows may show "Windows protected your PC". If you downloaded it from this page, choose **More info**, then **Run anyway**. With Smart App Control on, Windows 11 blocks unsigned apps and offers no way around it for a single one.

## Use it

A short guide opens the first time. After that, one shortcut is enough: **Alt+K** lists every function, unit, key and setting.

| Type | Get |
|---|---|
| `12.50 + 3.80` | 16.3 |
| `100 + 10%` | 110 |
| `width = 5 m`, then `width * 3.2 m` | 16 m² |
| `/ 2` at the start of a line | Half of the answer above |
| `Lunch: 12 + 4` | 16, with a label |

| Press | To |
|---|---|
| **Ctrl+Alt+C** | Show or hide Cally from anywhere in Windows |
| **Alt+C** | Copy the answer on this line |
| **Alt+N**, **Alt+W**, **Alt+R** | Open, close and reopen a page |
| **Alt+L** | Change the look |
| **Ctrl+S**, **Ctrl+O** | Save the page as a Markdown file, or open one |
| **Ctrl+Q** | Quit. Closing the window only hides it |

<details>
<summary>The other two looks: Precision and Terminal</summary>

![The Precision look, dark and compact](docs/images/precision.png)
![The Terminal look, dark and monospaced](docs/images/terminal.png)

</details>

**Good to know**

- Keys such as `=` and `'` turn into `+` and `²`. They are made for a US keyboard; **Alt+T** switches them off.
- On some keyboards, such as Polish, AltGr+C types a letter that Ctrl+Alt+C would catch. Press Alt+K, search "Show" and choose it to switch that shortcut off.
- `1,5` and `1.5` both mean one and a half. **Alt+M** chooses how answers look.
- A result marked `≈` is rounded.
- Your pages are in `%APPDATA%\app.cally.desktop\cally.json`. Copy that file to make a backup.

Found a problem or miss something? [Open an issue](https://github.com/PNoile/Cally/issues/new/choose). For security problems, see [SECURITY.md](SECURITY.md).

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

To release, raise the version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, update the [changelog](CHANGELOG.md) and push a tag such as `v0.3.0`. GitHub then prepares a draft release. See also [CONTRIBUTING.md](CONTRIBUTING.md).

## How it is built

| Folder | Contents |
|---|---|
| `src/engine` | The maths: numbers, units, reading a line, key replacements. It knows nothing about the screen, and `npm run build` fails if that changes |
| `src/app` | The screen: editor, tabs, saving, feature list and the three looks |
| `src-tauri` | The Windows part: window, save file, global shortcut, icon near the clock, installer |
| `tests`, `e2e`, `e2e-app` | Tests for the engine and saving, the page in a browser, and the built app |

Numbers are exact fractions for as long as possible, then decimals with 50 digits. A result marked `≈` is rounded.

## Licence

Cally is released under the [MIT licence](LICENSE). It uses:

| Part | Used for | Licence |
|---|---|---|
| [decimal.js](https://github.com/MikeMcl/decimal.js) | Roots, logarithms and angles | MIT |
| [CodeMirror](https://codemirror.net) | The text editor | MIT |
| [Tauri](https://tauri.app) and its plugins | The Windows app | MIT or Apache 2.0 |
| [Inter](https://rsms.me/inter/), [Newsreader](https://github.com/productiontype/Newsreader), [JetBrains Mono](https://www.jetbrains.com/lp/mono/) | Fonts, bundled through Fontsource | SIL Open Font License 1.1 |

The installer puts the licence texts of these and all smaller parts beside the app, in `THIRD-PARTY-LICENSES.txt`.
