import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3150";

export default defineConfig({
  testDir: "./test/ui",
  testMatch: [/registration-(guide|performance|calculator)\.spec\.ts/u],
  grepInvert: /linked from root, demo and demo-disabled mode/u,
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: "pnpm start --port 3150",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { NEXT_TELEMETRY_DISABLED: "1", AUTO_WORLD_DEMO: "0" },
  },
});
