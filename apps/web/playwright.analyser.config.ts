import { defineConfig } from "@playwright/test";

// Targeted run of the TASK-0209 browser checks: production web only, on a free port.
// The full suite (playwright.config.ts) also owns API 3210, which may be busy on a shared host.
const port = Number(process.env.AUTO_WORLD_ANALYSER_PORT ?? 3147);

export default defineConfig({
  testDir: "./test/ui",
  testMatch: /analyser\.spec\.ts$/u,
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  outputDir: "test-results/analyser",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: `pnpm start --port ${port}`,
    url: `http://127.0.0.1:${port}/analyser`,
    reuseExistingServer: false,
    timeout: 60000,
    env: { NEXT_TELEMETRY_DISABLED: "1", AUTO_WORLD_DEMO: "1" },
  },
});
