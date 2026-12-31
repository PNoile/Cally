# Contributing

Thanks for helping. Bug reports and ideas are as welcome as code.

- **Something is wrong or missing:** open an [issue](https://github.com/PNoile/Cally/issues/new/choose). For a wrong answer, include the exact line you typed.
- **A security problem:** follow [SECURITY.md](SECURITY.md) instead.
- **A larger change:** open an issue first, so nobody works on something that won't fit.

## What fits Cally

Cally stays small, works from the keyboard, is good without any setup, and never contacts the internet. Graphs, accounts and toolbars are left out on purpose. The [spec](docs/spec.md) has the details.

## Send a change

1. Set up the project as described in the [README](README.md#work-on-it).
2. Add a test that fails without your change.
3. Run `npm run build`, `npm test` and `npm run test:browser`. If you changed `src-tauri`, also run `npm run app:build` and then `npm run app:test`.
4. Open a pull request that says what changes for the person using Cally.

A new function goes into `src/engine/catalog.ts` and a new unit into `src/engine/units.ts`. Suggestions and the feature list pick them up from there.

By contributing you agree that your work is released under the [MIT licence](LICENSE).
