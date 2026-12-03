import { defineConfig } from "@playwright/test";

const port = Number(process.env.AUTO_WORLD_CARTE_GRISE_PORT ?? "3150");
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError("AUTO_WORLD_CARTE_GRISE_PORT invalide");
const baseURL = `http://127.0.0.1:${port}`;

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
    command: `pnpm start --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { NEXT_TELEMETRY_DISABLED: "1", AUTO_WORLD_DEMO: "0" },
  },
});
