import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { protectedRecovery, withCancellation } from "../data-infra/cancellation.mjs";
import { discardTestProject } from "../data-infra/ephemeral.mjs";
import { initProject, port, reset, sql, withProjectLock } from "../data-infra/runtime.mjs";
import { assertPublicationPreserved, readAll } from "../prototype-application/http.mjs";
import { launchServer } from "../prototype-application/launch-server.mjs";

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
