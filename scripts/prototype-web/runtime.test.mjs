import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter, getEventListeners } from "node:events";
import test from "node:test";
import { runServer } from "../prototype-application/server.mjs";
import { openWebApplication, startWebProcess } from "./runtime.mjs";
import { WEB_PROJECTION, WEB_SEED_INVOCATION } from "./profile.mjs";

test("web composition uses fixed local mode and closes only owned web then API resources", async () => {
  const calls = [];
  const app = await openWebApplication({}, { seed: true }, {
    assertWebPortAvailable: async () => calls.push("port"),
    openApplication: async (_state, options) => {
      assert.equal(options.port, 3211); assert.equal(options.projectionV2, WEB_PROJECTION);
      assert.equal(options.webSeed.invocationKey, WEB_SEED_INVOCATION); assert.equal(options.seed, true);
      calls.push("api"); return { port: 3211, close: async () => calls.push("api:close") };
    }, startWebProcess: async () => { calls.push("web"); return { url: "http://127.0.0.1:3111/demo", close: async () => calls.push("web:close") }; },
  });
  assert.equal(app.webUrl, "http://127.0.0.1:3111/demo");
  const first = app.close(); assert.equal(app.close(), first); await first;
  assert.deepEqual(calls, ["port", "api", "web", "web:close", "api:close"]);
});

test("occupied web port fails before opening or seeding API; wrong fixed port is rejected", async () => {
  let opened = false;
  await assert.rejects(openWebApplication({}, {}, {
    assertWebPortAvailable: async () => { throw new Error("busy"); },
    openApplication: async () => { opened = true; },
  }), /busy/u);
  assert.equal(opened, false);
  await assert.rejects(openWebApplication({}, { port: 3210 }), /prototype_web_fixed_port_required/u);
});

test("Next startup failure closes the API without touching any project volumes", async () => {
  let closed = 0;
  await assert.rejects(openWebApplication({}, {}, {
    assertWebPortAvailable: async () => {},
    openApplication: async () => ({ close: async () => { closed += 1; } }),
    startWebProcess: async () => { throw new Error("web_failed"); },
  }), /web_failed/u);
  assert.equal(closed, 1);
});

function launchChild() {
  return spawn(process.execPath, ["-e", "process.stdin.resume().once('end', () => process.exit(17))"],
    { stdio: ["pipe", "ignore", "ignore"] });
}

test("explicit web close shares one shutdown and reports voluntary termination", { timeout: 5000 }, async (t) => {
  const child = launchChild();
  t.after(() => child.kill());
  const web = await startWebProcess({
    launch: () => child, checkPort: async () => {}, fetcher: async () => ({ ok: true }),
  });
  const closing = web.close();
  assert.equal(web.close(), closing);
  await closing;
  assert.equal(await web.termination, undefined);
});

test("a failed signal does not confirm the web child has closed", async () => {
  const child = new EventEmitter();
  const { promise: attempted, resolve: signalAttempted } = Promise.withResolvers();
  child.kill = (signal) => {
    assert.equal(signal, "SIGTERM");
    child.emit("error", Object.assign(new Error("signal refused"), { code: "EPERM" }));
    signalAttempted();
    return false;
  };
  const web = await startWebProcess({
    checkPort: async () => {}, launch: () => child, fetcher: async () => ({ ok: true }),
  });
  let terminated = false;
  const termination = web.termination.then((reason) => { terminated = true; return reason; });
  const closing = web.close();
  try {
    await attempted;
    assert.equal(terminated, false);
  } finally {
    child.emit("close", 0, null);
    await closing;
  }
  assert.equal(await termination, undefined);
});

for (const concurrentSignal of [false, true]) {
  test(`owned child exits after ready${concurrentSignal ? " alongside cancellation" : ""}`, { timeout: 5000 }, async (t) => {
    const calls = [];
    const controller = new globalThis.AbortController();
    const state = { project: "aw-test-00000000-0000-4000-8000-000000000180" };
    let child;
    t.after(() => { controller.abort(); child?.kill(); });
    const checkPort = async () => {};
    const running = runServer(["--project", state.project], {
      signal: controller.signal, assertPrototypeExecution: () => {},
      loadProject: async () => state, prepareApplication: async () => {},
      openApplication: (project, options) => openWebApplication(project, options, {
        assertWebPortAvailable: checkPort,
        openApplication: async () => ({ port: 3211, close: async () => calls.push("close API") }),
        startWebProcess: ({ signal }) => startWebProcess({
          signal, checkPort, fetcher: async () => ({ ok: true }),
          launch() {
            child = launchChild();
            return child;
          },
        }),
      }),
      emit({ event }) {
        calls.push(event);
        if (event === "prototype_application_ready") {
          if (concurrentSignal) child.once("close", () => controller.abort("SIGTERM"));
          child.stdin.end();
        }
      },
      withProjectLock: async (owned, action) => { assert.equal(owned, state); calls.push("lock"); await action(); },
      stop: async (owned) => { assert.equal(owned, state); calls.push("stop"); },
    });
    if (concurrentSignal) await running;
    else await assert.rejects(running, { message: "prototype_web_unexpected_exit" });
    assert.equal(child.exitCode, 17);
    assert.equal(getEventListeners(controller.signal, "abort").length, 0);
    assert.deepEqual(calls, ["prototype_application_project", "prototype_application_ready", "close API", "lock", "stop"]);
  });
}
