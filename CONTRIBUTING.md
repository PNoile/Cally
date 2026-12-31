# Contributing

Thanks for helping. Bug reports and ideas are as welcome as code.

- **Something is wrong or missing:** open an [issue](https://github.com/PNoile/Cally/issues/new/choose). For a wrong answer, include the exact line you typed.
- **A security problem:** follow [SECURITY.md](SECURITY.md) instead.
- **A larger change:** open an issue first, so nobody works on something that won't fit.

## What fits Cally

Cally stays small, works from the keyboard, is good without any setup, and never contacts the internet. Graphs, accounts and toolbars are left out on purpose.

## Send a change

1. Set up the project as described below.
2. Add a test that fails without your change.
3. Run `npm run build`, `npm test` and `npm run test:browser`. If you changed `src-tauri`, also run `npm run app:build` and then `npm run app:test`.
4. Open a pull request that says what changes for the person using Cally.

A new function goes into `src/engine/catalog.ts` and a new unit into `src/engine/units.ts`. Suggestions and the feature list pick them up from there.

## Set up the project

You need [Node.js](https://nodejs.org) 22.12 or newer, [Rust](https://rustup.rs) 1.95 or newer and the Visual Studio C++ build tools. Run `npm install` once, then:

| Command | What it does |
|---|---|
| `npm run app` | Opens the app and updates it as the code changes |
| `npm run app:build` | Builds the app and its installer |
| `npm start` | Opens Cally as a page in the browser, with its own separate pages |
| `npm test` | Tests the maths, numbers, units, typing and saving |
| `npm run test:browser` | Tests the page, using the Edge that comes with Windows |
| `npm run app:test` | Tests the built app. It runs beside a Cally you have open |

## Licence

By contributing you agree that your work is released under the [MIT licence](LICENSE).
