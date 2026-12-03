import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createApplicationRuntime, openApplication } from "../prototype-application/runtime.mjs";
import { WEB_PROJECTION, WEB_SEED_INVOCATION, createWebSeedAdapter } from "./profile.mjs";
import { waitForWebServices } from "./readiness.mjs";

export const WEB_PORT = 3111;
export const WEB_PROCESS_LOST = "prototype_web_unexpected_exit";
const require = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const webDirectory = fileURLToPath(new URL("../../apps/web/", import.meta.url));
const webPreparation = createApplicationRuntime({ serviceHealth: waitForWebServices });

export function prepareWebApplication(state) {
  return webPreparation.prepareApplication(state, { targetMappingVersion: 2 });
}

export async function assertWebPortAvailable() {
  await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", () => reject(new Error("prototype_web_port_unavailable")));
    probe.listen(WEB_PORT, "127.0.0.1", () => probe.close((error) => error ? reject(error) : resolve()));
  });
}

// Only the owned Next process is stopped. The API lifecycle owns its clients and
// the CLI's existing project lifecycle stops services without deleting volumes.
export async function startWebProcess({ signal, launch = spawn, fetcher = globalThis.fetch,
  checkPort = assertWebPortAvailable } = {}) {
  if (signal?.aborted) throw new Error("prototype_web_cancelled");
  await checkPort();
  const child = launch(process.execPath, [require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(WEB_PORT)],
    { cwd: webDirectory, windowsHide: true, stdio: "ignore",
      env: { ...process.env, NODE_ENV: "production", AUTO_WORLD_DEMO: "1", AUTO_WORLD_WEB_BACKEND: "prototype" } });
  let ended = false;
  let closing;
  // A child can emit error when a signal fails while the process is still running.
  let childError = false;
  child.on("error", () => { childError = true; });
  const termination = new Promise((resolve) => {
    child.once("close", () => {
      ended = true;
      resolve(closing ? undefined : new Error(WEB_PROCESS_LOST));
    });
  });
  function close() {
    closing ??= Promise.resolve().then(async () => {
      if (ended) return;
      child.kill("SIGTERM");
      await Promise.race([termination, delay(10_000, undefined, { ref: false })]);
      if (!ended) {
        child.kill("SIGKILL");
        await Promise.race([termination, delay(5_000, undefined, { ref: false })]);
        if (!ended) throw new Error("prototype_web_shutdown_timeout");
      }
    });
    return closing;
  }
  try {
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      if (signal?.aborted) throw new Error("prototype_web_cancelled");
      if (ended || childError) throw new Error("prototype_web_early_exit");
      try {
        const response = await fetcher(`http://127.0.0.1:${WEB_PORT}/demo`,
          { redirect: "error", signal: globalThis.AbortSignal.timeout(2_000) });
        await response.body?.cancel();
        if (response.ok && !ended && !childError) return Object.freeze({ url: `http://127.0.0.1:${WEB_PORT}/demo`, termination, close });
      } catch { /* Wait only for this child to become ready; no alternate backend. */ }
      await delay(100, undefined, signal ? { signal } : {});
    }
    throw new Error("prototype_web_readiness_timeout");
  } catch (error) {
    await close();
    throw error;
  }
}

export function assertWebStartupOptions(options) {
  if (options.port !== undefined && options.port !== 3211) throw new Error("prototype_web_fixed_port_required");
  if (options.apiOnly && options.consume === false) throw new Error("prototype_web_api_consumer_required");
}

export async function openWebApplication(state, options = {}, dependencies = {}) {
  assertWebStartupOptions(options);
  const { apiOnly = false, ...applicationOptions } = options;
  if (!apiOnly) await (dependencies.assertWebPortAvailable ?? assertWebPortAvailable)();
  const application = await (dependencies.openApplication ?? openApplication)(state,
    { ...applicationOptions, port: 3211, projectionV2: WEB_PROJECTION,
      webSeed: { adapter: createWebSeedAdapter(), invocationKey: WEB_SEED_INVOCATION } });
  if (apiOnly) return application;
  let web;
  try {
    web = await (dependencies.startWebProcess ?? startWebProcess)({ signal: options.signal });
  } catch (error) {
    await application.close();
    throw error;
  }
  let closing;
  return Object.freeze({ ...application, webUrl: web.url, termination: web.termination, close() {
    closing ??= (async () => {
      try { await web.close(); } finally { await application.close(); }
    })();
    return closing;
  } });
}
