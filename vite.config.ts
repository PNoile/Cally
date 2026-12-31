import { defineConfig } from "vitest/config";

export default defineConfig({
  // The port is fixed because the browser stores saved pages per address.
  server: { port: 4870, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  build: { target: "es2023" },
  test: { include: ["tests/**/*.test.ts"] },
});
