# Cally

A personal calculator, built because no existing one quite fit.

It works like a notepad: type on any line and the answer appears beside it. Everything is saved, and nothing needs the mouse.

## Status

The first prototype is built. It is a web page that runs on your own computer and works offline. It is not yet the Windows app. The next step is trying it on real work and choosing a look, as described in the [spec](docs/spec.md).

## Use it

You need [Node.js](https://nodejs.org) 22.12 or newer. Run `npm install` once, then:

| Command | What it does |
|---|---|
| `npm start` | Opens Cally in the browser, at `http://localhost:4870` |
| `npm test` | Tests the maths, numbers, units, typing and saving |
| `npm run test:browser` | Tests the page itself, using the Edge that comes with Windows |
| `npm run build` | Checks the types and builds the page into `dist` |

Pages are saved in the browser you use, so open Cally in the same one each time. Clearing that browser's site data deletes them.

**Press Alt+K in Cally** for a searchable list of every function, unit, key and shortcut.

## How it is built

| Folder | Contents |
|---|---|
| `src/engine` | The maths: numbers, units, reading a line, key replacements. It knows nothing about the screen, and `npm run build` fails if that changes |
| `src/app` | The screen: editor, tabs, saving, feature list and the three looks |
| `tests`, `e2e` | Tests for the engine and saving, and for the page in a browser |

Numbers are exact fractions for as long as possible, then decimals with 50 digits. A result marked `≈` is rounded.

## Licences of what Cally uses

| Part | Used for | Licence |
|---|---|---|
| [decimal.js](https://github.com/MikeMcl/decimal.js) | Roots, logarithms and angles | MIT |
| [CodeMirror](https://codemirror.net) | The text editor | MIT |
| [Inter](https://rsms.me/inter/), [Newsreader](https://github.com/productiontype/Newsreader), [JetBrains Mono](https://www.jetbrains.com/lp/mono/) | Fonts, bundled through Fontsource | SIL Open Font License 1.1 |

All of these allow use in a finished app, as long as their licence texts come with it.
