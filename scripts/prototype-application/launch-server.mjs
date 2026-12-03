import { spawn } from "node:child_process";
import { clearTimeout, setTimeout } from "node:timers";
import { fileURLToPath } from "node:url";
import { root } from "../data-infra/runtime.mjs";
import { DEFAULT_PORT as APPLICATION_PORT } from "./runtime.mjs";

// Child output is only interpreted against the readiness schema, never copied to evidence.
export async function launchServer(state, { seed = false, web = false, apiOnly = false } = {}) {
  if (apiOnly && !web) throw new Error("api_only_requires_web_profile");
  const entry = web ? "../prototype-web/server.mjs" : "./server.mjs";
  const child = spawn(process.execPath, ["--conditions=auto-world-prototype", "--conditions=auto-world-demo",
    fileURLToPath(new URL(entry, import.meta.url)), ...(apiOnly ? ["--api-only"] : []),
    "--project", state.project, ...(seed ? ["--seed"] : [])],
  { cwd: root, stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
  let ended;
  const closed = new Promise((resolve) => {
    child.once("close", (code, signal) => { ended = { code, signal }; resolve(ended); });
    child.once("error", () => { ended = { code: -1, signal: null }; resolve(ended); });
  });
  const ready = new Promise((resolve, reject) => {
    let buffer = "";
    let listenerReady = false;
    let consumerObserved = false;
    const timer = setTimeout(() => reject(new Error("application_child_readiness_timeout")), 240_000);
    closed.then(() => { clearTimeout(timer); reject(new Error("application_child_early_exit")); });
    child.stdout.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      if (buffer.length > 16_384) { clearTimeout(timer); reject(new Error("application_child_output_limit")); return; }
      const lines = buffer.split("\n"); buffer = lines.pop();
      for (const line of lines) {
        let value;
        try { value = JSON.parse(line); } catch { continue; }
        if (value.event === "prototype_application_ready" && value.project === state.project && value.port === APPLICATION_PORT) {
          if (apiOnly && Object.hasOwn(value, "webUrl")) {
            clearTimeout(timer); reject(new Error("unexpected_web_url_in_api_readiness")); return;
          }
          listenerReady = true;
        }
        if (value.event === "prototype_application_signal" && value.name === "application_health"
            && value.pending === 0 && value.alert === "none") consumerObserved = true;
        if (listenerReady && consumerObserved) { clearTimeout(timer); resolve(); }
      }
    });
  });
  async function close(signal = "SIGTERM") {
    if (!ended) child.kill(signal);
    let timer;
    try {
      return await Promise.race([closed, new Promise((_, reject) => {
        timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error("application_child_shutdown_timeout")); }, 90_000);
      })]);
    } finally { clearTimeout(timer); }
  }
  try { await ready; } catch (error) { await close(); throw error; }
  return { close, url: `http://127.0.0.1:${APPLICATION_PORT}` };
}
