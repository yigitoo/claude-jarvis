/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import pkg from "./package.json" with { type: "json" };
import { materialIcons } from "./scripts/material-icons-plugin";

// The daemon listens on 127.0.0.1:7777 and serves the built app itself in production.
// In dev, Vite proxies the API so the app and API share an origin (same as production).
const daemon = process.env.JARVIS_DAEMON_URL ?? "http://127.0.0.1:7777";

export default defineConfig({
  plugins: [react(), tailwindcss(), materialIcons()],
  base: "/",
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: {
    host: true,
    proxy: {
      "/v1": { target: daemon, changeOrigin: false },
    },
  },
  preview: {
    proxy: { "/v1": { target: daemon, changeOrigin: false } },
  },
  build: {
    target: "es2022",
    sourcemap: true,
    // The chart renderer chunk (Vega) is ~870 kB but loads only when a chart is opened.
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test-setup.ts"],
    // Node 25+ ships its own global localStorage, which is undefined without
    // --localstorage-file and hides jsdom's. Turn it off in the test workers.
    execArgv: ["--no-experimental-webstorage"],
  },
});
