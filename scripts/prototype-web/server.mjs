import { withCancellation } from "../data-infra/cancellation.mjs";
import { parseArguments, runServer } from "../prototype-application/server.mjs";
import { assertWebStartupOptions, prepareWebApplication, openWebApplication, WEB_PROCESS_LOST } from "./runtime.mjs";

try {
  const apiOnly = process.argv[2] === "--api-only";
  const args = process.argv.slice(apiOnly ? 3 : 2);
  assertWebStartupOptions({ ...parseArguments(args), apiOnly });
  await withCancellation(() => runServer(args, {
    prepareApplication: prepareWebApplication,
    openApplication: (state, options) => openWebApplication(state, { ...options, apiOnly }),
    emit(value) {
      console.log(JSON.stringify(!apiOnly && value.event === "prototype_application_ready"
        ? { ...value, webUrl: "http://127.0.0.1:3111/demo" } : value));
    },
  }), { processExit: true });
} catch (error) {
  const code = error?.message === WEB_PROCESS_LOST ? WEB_PROCESS_LOST : "prototype_web_start_failed";
  console.error(JSON.stringify({ event: "prototype_web_failed", code }));
  if (!process.exitCode) process.exitCode = 1;
}
