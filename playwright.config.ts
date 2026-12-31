import { defineConfig } from "@playwright/test";

// Uses the Edge that ships with Windows, so no browser download is needed.
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:4871", channel: "msedge", viewport: { width: 1180, height: 820 } },
  webServer: { command: "npx vite --port 4871 --bypass-lock", url: "http://localhost:4871", reuseExistingServer: false },
});
