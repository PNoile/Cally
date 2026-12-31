import { defineConfig } from "@playwright/test";

// Drives the built Windows app itself. Run "npm run app:build" first, and quit Cally if it is open.
export default defineConfig({ testDir: "e2e-app", workers: 1, timeout: 45_000 });
