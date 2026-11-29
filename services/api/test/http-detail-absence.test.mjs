import assert from "node:assert/strict";
import test from "node:test";
import { createSyntheticDescriptionHarness, createSyntheticHarness } from "@auto-world/synthetic-connector/demo";
import { createSyntheticDemoReadPort, createSyntheticDemoReadPortV2 } from "../demo/createSyntheticDemoReadPort.mjs";
import { createDemoApi } from "../dist/index.js";

const NOW = Date.parse("2026-10-14T10:00:00.000Z");
const ABSENT = "lst_absent";
const PARTIAL_B = "lst_8506dc4748aec1fc4df085a2bbd118f048ae3d61b51bf8d9e2bdbd3d9be7d47f";
const headers = { host: "127.0.0.1:3210" };

function routes(t, version, port, nowMs) {
  const api = createDemoApi({ readPort: port, ...(version === 2 && { readPortV2: port }), clock: () => new Date(nowMs()) });
  t.after(() => api.close());
  return {
    detail: (id) => api.inject({ method: "GET", url: `/v${version}/demo/listings/${id}`, headers }),
    search: (filters = {}) => api.inject({ method: "POST", url: `/v${version}/demo/search`, headers,
      payload: { schemaVersion: version, sort: "listing_asc", ...filters } }),
  };
}

function expectError(reply, status, code) {
  assert.equal(reply.statusCode, status, reply.body);
  assert.deepEqual(reply.json().error, { code });
}

async function expectExisting(api, id, state) {
  const reply = await api.detail(id);
  assert.equal(reply.statusCode, 200, reply.body);
  const { data } = reply.json();
  assert.equal(data.state, state);
  assert.deepEqual(data.results.map(({ listingId, availability }) => [listingId, availability]), [[id, "active"]]);
}

async function expectUncertain(api, port, id, state) {
  expectError(await api.detail(id), 503, "read_unavailable");
  const context = { requestId: "req_0123456789abcdef0123456789abcdef", signal: new globalThis.AbortController().signal };
  assert.deepEqual(await port.getListing(id, context), { success: false, error: { code: "read_unavailable" } });
  assert.deepEqual(await port.getListing(id, { ...context, signal: globalThis.AbortSignal.abort() }),
    { success: false, error: { code: "cancelled" } });
  const empty = await api.search({ priceMaxMinor: 0 });
  assert.equal(empty.statusCode, 200, empty.body);
  assert.deepEqual(empty.json().data.results, []);
  assert.equal(empty.json().data.state, state);
}

for (const [version, createPort] of [[1, createSyntheticDemoReadPort], [2, createSyntheticDemoReadPortV2]]) {
  test(`V${version} missing detail is certain only while the complete snapshot is fresh`, async (t) => {
    let now = NOW;
    const nowMs = () => now;
    const port = await createPort({ nowMs });
    const api = routes(t, version, port, nowMs);
    const { data } = (await api.search()).json();
    const id = data.results[0].listingId;
    assert.equal(data.state, "complete");
    now = Date.parse(data.dataAsOf) + 60_000;
    expectError(await api.detail(ABSENT), 404, "not_found");
    await expectExisting(api, id, "complete");
    now += 1_000;
    await expectExisting(api, id, "stale");
    await expectUncertain(api, port, ABSENT, "stale");
  });

  test(`V${version} HTTP checks successful empty detail envelopes from an injected port`, async (t) => {
    const port = await createPort({ nowMs: () => NOW });
    const api = routes(t, version, port, () => NOW);
    const { data } = (await api.search()).json();
    const { totalCount, ...base } = data;
    assert.ok(totalCount > 0);
    let envelope;
    const injected = routes(t, version, { ...port, getListing: async () => ({ success: true, data: envelope }) }, () => NOW);
    for (const fields of [
      { state: "complete", totalCount: 1 },
      { state: "partial", reason: "projection_incomplete" },
      { state: "stale", reason: "projection_stale", dataAsOf: new Date(NOW - 61_000).toISOString() },
    ]) {
      envelope = { ...base, ...fields, results: [] };
      expectError(await injected.detail(ABSENT), 503, "read_unavailable");
    }
  });
}

test("V1 publication-partial-b becomes readable when the full corpus completes", async (t) => {
  const harness = createSyntheticHarness({ initialTime: NOW });
  assert.equal((await harness.run("partialInterrupted")).status, "failed");
  const nowMs = () => harness.time.clock.nowMs();
  const port = await createSyntheticDemoReadPort({ harness, nowMs });
  const api = routes(t, 1, port, nowMs);
  const { data } = (await api.search()).json();
  await expectExisting(api, data.results[0].listingId, "partial");
  await expectUncertain(api, port, PARTIAL_B, "partial");
  assert.equal((await harness.run("partialFull")).status, "completed");
  await expectExisting(api, PARTIAL_B, "complete");
});

test("V2 committed description page without full finalization cannot establish absence", async (t) => {
  const harness = createSyntheticDescriptionHarness({ initialTime: NOW });
  harness.ports.store.finalizeFullRun = async () => { throw new Error("fixture finalization interrupted"); };
  const run = await harness.run("descriptionBaseline");
  assert.equal(run.error.phase, "finalize");
  const nowMs = () => harness.time.clock.nowMs();
  const port = await createSyntheticDemoReadPortV2({ harness, nowMs });
  const api = routes(t, 2, port, nowMs);
  const { data } = (await api.search()).json();
  await expectExisting(api, data.results[0].listingId, "partial");
  await expectUncertain(api, port, ABSENT, "partial");
});
