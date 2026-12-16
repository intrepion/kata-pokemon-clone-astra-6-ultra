import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  use: {
    baseURL: "http://127.0.0.1:43861",
    headless: true,
    launchOptions: { chromiumSandbox: process.env.COVERAGE_LOCAL_SANDBOX === "1" },
    viewport: { width: 1440, height: 1000 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run dev -- --port 43861 --strictPort",
    url: "http://127.0.0.1:43861",
    reuseExistingServer: false,
  },
});
