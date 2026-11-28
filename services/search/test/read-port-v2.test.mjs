import assert from "node:assert/strict";
import { test } from "node:test";
import { createDemoApi } from "@auto-world/api";
import { SYNTHETIC_DESCRIPTION_TAXONOMY_RELEASE } from "@auto-world/synthetic-connector/demo";
import { createSearchReadPortV2 } from "../.prototype-dist/read-port-v2.js";
import { createSearchKeywordReadPort } from "../.prototype-dist/read-port-v3.js";

const NOW = Date.parse("2026-01-01T00:01:00.000Z");
const fixtureVersion = "synthetic-prototype-web-v2";
const catalog = { schemaVersion: 2, dataMode: "synthetic", fixtureVersion,
  taxonomyRelease: SYNTHETIC_DESCRIPTION_TAXONOMY_RELEASE };
const taxonomyRelease = { catalogId: SYNTHETIC_DESCRIPTION_TAXONOMY_RELEASE.catalogId,
  releaseId: SYNTHETIC_DESCRIPTION_TAXONOMY_RELEASE.releaseId, revision: SYNTHETIC_DESCRIPTION_TAXONOMY_RELEASE.revision };
const listingId = `lst_${"1".repeat(64)}`;
const item = { listingId, availability: "active", price: { status: "unavailable" }, mileage: { status: "unavailable" }, evidence: [],
  description: { status: "unavailable" }, descriptionEvidence: [] };
const publication = (overrides = {}) => ({ indexName: `aw-v2-search-${"a".repeat(32)}`, revision: 1, mappingVersion: 2,
  snapshot: { schemaVersion: 2, fixtureVersion, taxonomyRelease,
    mapperVersion: "synthetic-prototype-web-mapper-v2", profileFingerprint: `prf_${"b".repeat(64)}`,
    dataAsOf: "2026-01-01T00:00:30.000Z", completeness: "complete", fingerprint: "c".repeat(64) },
  documentCount: 1, pendingRelevant: false, ...overrides });
const context = (signal = new globalThis.AbortController().signal) => ({ requestId: `req_${"1".repeat(32)}`, signal });

test("V2 catalog, filters and detail are bound to the persistent publication", async () => {
  const calls = [];
  const port = createSearchReadPortV2({ catalog, loadPublication: async () => publication(), nowMs: () => NOW,
    search: {
      async searchV2(indexName, query, offset) { calls.push({ indexName, query, offset }); return { results: [item], total: 1 }; },
      async detailV2() { return item; },
    } });
  assert.deepEqual(await port.catalog(context()), { success: true, data: catalog });
  const result = await port.search({ schemaVersion: 2, sort: "price_asc", makeId: SYNTHETIC_DESCRIPTION_TAXONOMY_RELEASE.makes[0].makeId }, context());
  assert.equal(result.success, true);
  assert.equal(result.data.state, "complete");
  assert.equal(result.data.totalCount, 1);
  assert.equal(calls[0].offset, 0);
  assert.equal((await port.getListing(listingId, context())).success, true);
});

test("V2 refuses mismatched release, V1 publication and malformed queries without transport fallback", async () => {
  let current = publication({ mappingVersion: 1 });
  let calls = 0;
  const port = createSearchReadPortV2({ catalog, loadPublication: async () => current, nowMs: () => NOW,
    search: { async searchV2() { calls += 1; return { results: [], total: 0 }; }, async detailV2() { calls += 1; return null; } } });
  assert.deepEqual(await port.search({ schemaVersion: 2, sort: "listing_asc" }, context()), { success: false, error: { code: "read_unavailable" } });
  current = publication({ snapshot: { ...publication().snapshot, fixtureVersion: "other-fixture" } });
  assert.deepEqual(await port.catalog(context()), { success: false, error: { code: "read_unavailable" } });
  assert.deepEqual(await port.search({ schemaVersion: 2, sort: "invalid" }, context()), { success: false, error: { code: "invalid_query" } });
  assert.equal(calls, 0);
});

for (const schemaVersion of [2, 3]) {
  test(`V${schemaVersion} HTTP identity filters use the configured persistent catalog`, async (t) => {
    const extraMake = "make_zenith_fictive";
    const extraModel = "model_zenith_z1_fictif";
    const release = { ...catalog.taxonomyRelease, releaseId: "taxrel_demo_description_2", revision: 2,
      makes: [...catalog.taxonomyRelease.makes, { ...catalog.taxonomyRelease.makes[0], makeId: extraMake }],
      models: [...catalog.taxonomyRelease.models, { ...catalog.taxonomyRelease.models[0], makeId: extraMake, modelId: extraModel }] };
    const reference = { catalogId: release.catalogId, releaseId: release.releaseId, revision: release.revision };
    const current = publication({ snapshot: { ...publication().snapshot, taxonomyRelease: reference } });
    const searchIndex = t.mock.fn(async () => ({ results: [], total: 0 }));
    const loadPublication = t.mock.fn(async () => current);
    const options = { catalog: { ...catalog, taxonomyRelease: release }, loadPublication,
      search: { searchV2: searchIndex, searchKeyword: searchIndex, detailV2: assert.fail }, nowMs: () => NOW };
    const app = createDemoApi({ readPort: { search: assert.fail, getListing: assert.fail }, readPortV2: createSearchReadPortV2(options),
      keywordReadPort: createSearchKeywordReadPort(options), clock: () => new Date(NOW) });
    t.after(() => app.close());
    const request = (filters) => app.inject({ method: "POST", url: `/v${schemaVersion}/demo/search`,
      headers: { host: "127.0.0.1:3210" }, payload: { schemaVersion, sort: "listing_asc", ...filters } });

    for (const filters of [
      { makeId: "make_unknown" },
      { makeId: "make_aurora_fictive", modelId: "model_unknown" },
      { makeId: "make_aurora_fictive", modelId: "model_boreal_b1_fictif" },
      { modelId: extraModel },
    ]) {
      await t.test(JSON.stringify(filters), async () => {
        searchIndex.mock.resetCalls();
        const reply = await request(filters);
        assert.equal(reply.statusCode, 400, reply.body);
        assert.equal(reply.json().schemaVersion, schemaVersion);
        assert.deepEqual(reply.json().error, { code: "invalid_query" });
        assert.equal(loadPublication.mock.callCount(), 0);
        assert.equal(searchIndex.mock.callCount(), 0);
      });
    }

    for (const filters of [{ makeId: extraMake }, { makeId: extraMake, modelId: extraModel },
      ...(schemaVersion === 3 ? [{ text: "absent catalogue" }] : [])]) {
      searchIndex.mock.resetCalls();
      const reply = await request(filters);
      assert.equal(reply.statusCode, 200, reply.body);
      const { data } = reply.json();
      assert.deepEqual(data.taxonomyRelease, reference);
      assert.equal(data.totalCount, 0);
      assert.deepEqual(data.results, []);
      assert.equal(searchIndex.mock.callCount(), 1);
      assert.deepEqual(searchIndex.mock.calls[0].arguments[1], { schemaVersion, sort: "listing_asc", ...filters });
      if (filters.text) assert.deepEqual(searchIndex.mock.calls[0].arguments[2], []);
    }
  });
}
