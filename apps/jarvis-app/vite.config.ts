/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The daemon listens on 127.0.0.1:7777 and serves the built app itself in production.
// In dev, Vite proxies the API so the app and API share an origin (same as production).
const daemon = process.env.JARVIS_DAEMON_URL ?? "http://127.0.0.1:7777";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "/",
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
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test-setup.ts"],
  },
});
