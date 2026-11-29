import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { performance } from "node:perf_hooks";
import { protectedRecovery, withCancellation } from "../data-infra/cancellation.mjs";
import { discardTestProject } from "../data-infra/ephemeral.mjs";
import { initProject, port, reset, sql, withProjectLock } from "../data-infra/runtime.mjs";
import { assertPublicationPreserved, readAll } from "../prototype-application/http.mjs";
import { launchServer } from "../prototype-application/launch-server.mjs";
import { WEB_CATALOG, WEB_FIXTURE_VERSION } from "./profile.mjs";

async function filtered(status) {
  const response = await globalThis.fetch("http://127.0.0.1:3111/api/demo/v3/search", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ schemaVersion: 3, text: "modele", sort: "price_desc", mileageMaxKm: 12_000 }),
    signal: globalThis.AbortSignal.timeout(7_000), redirect: "error",
  });
  assert.equal(response.status, status);
  const envelope = await response.json();
  if (status === 503) assert.equal(envelope.error.code, "read_unavailable");
  else {
    assert.equal(envelope.data.results.length, 15);
    assert.equal(envelope.data.nextCursor, undefined);
    return envelope.data.results;
  }
}

const publication = async (state) => JSON.parse(await sql(state, "SELECT aw_search.publication()"));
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
  // The target cannot be supplied by a caller. Both the index name and its endpoint
  // come from the freshly allocated project's own database and service binding.
  const state = await initProject({ test: true });
  let controller;
  try {
    controller = await launchServer(state, { web: true });
    assert.equal((await sql(state, "SELECT aw_search.publication() IS NULL AND NOT halted FROM aw_search.consumer")).trim(), "t");
    assert.equal((await sql(state, "SELECT count(*) FROM aw_search.batch")).trim(), "0");
    await controller.close();

    await verifySeparateWebApi(state);
    controller = await launchServer(state, { web: true, seed: true });
    const before = await readAll(controller.url, { expectedCount: 1000 });
    const criteriaBefore = await filtered(200);
    const original = await publication(state);
    assert.equal(original.pendingRelevant, false);
    assert.equal(original.snapshot.dataAsOf, before.dataAsOf);
    const committedAt = (await sql(state, `SELECT receipt #>> '{mutation,record,recordedAt}'
      FROM aw_connector.mutations WHERE kind='full.finalized'`, { role: "reader" })).trim();
    assert.equal(before.dataAsOf, committedAt);
    const originalReceipts = await receipts(state);
    console.log("PASS seeded inventory, criteria and canonical timestamp");
    await controller.close();

    controller = await launchServer(state, { web: true });
    assert.deepEqual(await publication(state), original);
    assert.match(original.indexName, /^aw-v2-search-[a-f0-9]{32}$/u);
    const endpoint = await port(state, "opensearch", 9200);
    const removed = await globalThis.fetch(`http://127.0.0.1:${endpoint}/${original.indexName}`, {
      method: "DELETE", redirect: "error", signal: globalThis.AbortSignal.timeout(5_000),
    });
    assert.equal(removed.status, 200);
    assert.equal((await removed.json()).acknowledged, true);
    await filtered(503);
    console.log("PASS unchanged healthy restart and HTTP 503 after owned index loss");
    await controller.close();

    const start = performance.now();
    controller = await launchServer(state, { web: true });
    assert.deepEqual(await filtered(200), criteriaBefore);
    const restartToReadableMs = Math.round(performance.now() - start);
    assertPublicationPreserved(await readAll(controller.url, { expectedCount: 1000 }), before);
    const recovered = await publication(state);
    assert.equal(recovered.revision, original.revision + 1);
    assert.notEqual(recovered.indexName, original.indexName);
    assert.equal(recovered.snapshot.dataAsOf, before.dataAsOf);
    assert.equal(await receipts(state), originalReceipts);
    console.log(JSON.stringify({ event: "startup_recovery_verified", documents: before.results.length,
      filteredPageSize: criteriaBefore.length, dataAsOf: before.dataAsOf, restartToReadableMs }));
  } finally {
    await protectedRecovery(async () => {
      try { await controller?.close(); } finally {
        await withProjectLock(state, async () => { await reset(state); await discardTestProject(state); });
      }
    });
  }
}, { processExit: true });
