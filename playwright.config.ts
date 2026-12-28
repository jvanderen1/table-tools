import { defineConfig, devices } from "@playwright/test";

const production = process.env.PLAYWRIGHT_PRODUCTION === "1";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  expect: {
    toHaveScreenshot: {
      pathTemplate: "{testDir}/visuals/{projectName}/{arg}{ext}",
      scale: "css",
      animations: "disabled",
      maxDiffPixels: 20,
      threshold: 0.1,
    },
  },
  use: {
    baseURL: "http://127.0.0.1:5179/table-tools/",
    trace: "on-first-retry",
  },
  webServer: {
    command: `bun run ${production ? "preview" : "dev"} -- --port 5179 --strictPort --host 127.0.0.1`,
    url: "http://127.0.0.1:5179/table-tools/",
    reuseExistingServer: !process.env.CI && !production,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(production
      ? [
          {
            name: "mobile-webkit",
            testMatch: /(?:routes|motion|layout)\.spec\.ts/,
            use: { ...devices["iPhone 13"] },
          },
        ]
      : []),
  ],
});
