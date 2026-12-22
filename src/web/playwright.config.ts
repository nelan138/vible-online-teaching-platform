import { defineConfig } from "@playwright/test";

const browsers = [
  { name: "chrome", use: { browserName: "chromium", channel: "chrome" } },
  { name: "edge", use: { browserName: "chromium", channel: "msedge" } },
  { name: "firefox", use: { browserName: "firefox" } },
  { name: "webkit", use: { browserName: "webkit" } },
] as const;

export default defineConfig({
  testDir: "./test/browser",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    timezoneId: "UTC",
  },
  projects: process.env.PA4_BROWSERS === "all"
    ? browsers.flatMap(({ name, use }) => [360, 1366].map(width => ({
        name: `${name}-${width}`, use: { ...use, viewport: { width, height: 800 } },
      })))
    : [{ name: "chromium", use: { browserName: "chromium", viewport: { width: 1366, height: 800 } } }],
});
