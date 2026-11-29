import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { protectedRecovery, withCancellation } from "../data-infra/cancellation.mjs";
import { discardTestProject } from "../data-infra/ephemeral.mjs";
import { initProject, reset, sql, withProjectLock } from "../data-infra/runtime.mjs";
import { assertPublicationPreserved, readAll } from "../prototype-application/http.mjs";
import { launchServer } from "../prototype-application/launch-server.mjs";
import { WEB_CATALOG, WEB_FIXTURE_VERSION } from "./profile.mjs";

const receipts = (state) => sql(state, "SELECT count(*) FROM aw_connector.outbox", { role: "reader" });

async function readWebApi(base, path, query) {
  const response = await globalThis.fetch(new URL(path, base), {
    ...(query && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(query) }),
    signal: globalThis.AbortSignal.timeout(7_000), redirect: "error",
  });
  assert.equal(response.status, 200);
  const envelope = await response.json();
  assert.equal(envelope.schemaVersion, query?.schemaVersion ?? 2);
  assert.equal(envelope.data.fixtureVersion, WEB_FIXTURE_VERSION);
  return envelope.data;
}

async function readAndStopWebApi(state, seed) {
  const server = await launchServer(state, { web: true, apiOnly: true, seed });
  try {
    assert.deepEqual(await readWebApi(server.url, "/v2/demo/catalog"), WEB_CATALOG);
    const criteria = { sort: "price_asc", makeId: "make_aurora_fictive", modelId: "model_aurora_a1_fictif",
      firstRegistrationYear: 2016, priceMaxMinor: 4_000_000, mileageMaxKm: 200_000 };
    const v2 = await readWebApi(server.url, "/v2/demo/search", { schemaVersion: 2, ...criteria });
    const v3 = await readWebApi(server.url, "/v3/demo/search", { schemaVersion: 3, ...criteria, text: "modele" });
    assert.deepEqual(v2.results.slice(0, 2).map(row => [row.price.value.amountMinor, row.mileage.value.amount]),
      [[802_500, 10_125], [852_500, 12_625]]);
    assert.deepEqual(v3.results, v2.results);
    return { inventory: await readAll(server.url, { expectedCount: 1000 }), filtered: v2.results,
      receipts: await receipts(state) };
  } finally {
    assert.deepEqual(await server.close("SIGTERM"), { code: 143, signal: null });
  }
}

async function verifySeparateWebApi(state) {
  let connections = 0;
  const frontend = createServer((_request, response) => response.end("separate frontend"));
  frontend.on("connection", () => { connections += 1; });
  try {
    frontend.listen(3111, "127.0.0.1");
    await once(frontend, "listening");
    const before = await readAndStopWebApi(state, true);
    const resumed = await readAndStopWebApi(state, false);
    assertPublicationPreserved(resumed.inventory, before.inventory);
    assert.deepEqual(resumed.filtered, before.filtered);
    assert.equal(resumed.receipts, before.receipts);
    assert.equal(connections, 0);
    const response = await globalThis.fetch("http://127.0.0.1:3111/", {
      redirect: "error", signal: globalThis.AbortSignal.timeout(5_000),
    });
    assert.equal(await response.text(), "separate frontend");
    console.log(JSON.stringify({ event: "web_api_restart_verified", documents: resumed.inventory.results.length,
      dataAsOf: resumed.inventory.dataAsOf, frontendPort: 3111 }));
  } finally {
    if (frontend.listening) await frontend[Symbol.asyncDispose]();
  }
}

await withCancellation(async () => {
  const state = await initProject({ test: true });
  try {
    await verifySeparateWebApi(state);
  } finally {
    await protectedRecovery(() => withProjectLock(state, async () => {
      await reset(state);
      await discardTestProject(state);
    }));
  }
}, { processExit: true });
