import assert from "node:assert/strict";
import test from "node:test";
import { createDemoClient, createDemoClientV2 } from "../.test-dist/src/demo/client.js";
import { buildComparisonLink, encodeComparisonLinkFragment } from "../.test-dist/src/demo/comparison-link.js";
import { buildPublicationLink } from "../.test-dist/src/demo/publication-link.js";
import { buildSearchLink, encodeSearchLinkFragment } from "../.test-dist/src/demo/search-link.js";
import { reportsForListing } from "../.test-dist/src/demo/vehicle-reports.js";

const id = "lst_5696220ef97cf2af439e0279456ea36c70dd3df4e97b4455fc1577fa81aa8863";
const origin = "https://example.test";

// Each import reads the same config that Next loads for its build.
async function configFor(t, flag) {
  const previous = process.env;
  process.env = { ...previous };
  t.after(() => { process.env = previous; });
  if (flag === undefined) delete process.env.AUTO_WORLD_RECETTE_BUILD;
  else process.env.AUTO_WORLD_RECETTE_BUILD = flag;
  return (await import(`../next.config.mjs?build=${flag}`)).default;
}

for (const [flag, prefix] of [[undefined, ""], ["0", ""], ["1", "/recette"]]) {
  test(`build ${flag ?? "default"} uses the same paths for Next, API reads, reports and shared links`, async (t) => {
    const config = await configFor(t, flag);
    assert.equal(config.basePath, prefix);
    assert.equal(config.env.AUTO_WORLD_DEMO_BASE_PATH, prefix);
    assert.deepEqual(await config.redirects(), prefix ? [{ source: "/", destination: "/demo", permanent: false }] : []);
    Object.assign(process.env, config.env);

    const requests = [];
    const fetchImpl = async (url) => {
      requests.push(url);
      return { status: 503, text: async () => "" };
    };
    const client = createDemoClient({ fetchImpl });
    const current = createDemoClientV2({ fetchImpl });
    await client.search({ schemaVersion: 1 });
    await client.listing(id);
    await current.catalog();
    const criteria = { query: { schemaVersion: 2, sort: "listing_asc" } };
    await current.search(criteria.query);
    await current.search({ schemaVersion: 3, sort: "listing_asc", text: "modele" });
    await current.listing(id);
    assert.deepEqual(requests, [
      "/api/demo/search", `/api/demo/listings/${id}`, "/api/demo/v2/catalog",
      "/api/demo/v2/search", "/api/demo/v3/search", `/api/demo/v2/listings/${id}`,
    ].map(path => prefix + path));

    const page = origin + "/unrelated/path?track=1#saved";
    const base = origin + prefix + "/demo";
    const ids = [id, "lst_synthetic-02"];
    assert.equal(buildPublicationLink(id, page), `${base}#detail/${id}`);
    assert.equal(buildSearchLink(criteria, page), base + encodeSearchLinkFragment(criteria));
    assert.equal(buildComparisonLink(ids, page), base + encodeComparisonLinkFragment(ids));
    assert.deepEqual(reportsForListing(id).map(item => item.href), [
      `${prefix}/demo/rapports/${id}/b2-parcours`, `${prefix}/demo/rapports/${id}/b2-kilometrage`,
    ]);
  });
}

test("a deployment cannot supply its own mount path", async (t) => {
  await assert.rejects(configFor(t, "/another"), /AUTO_WORLD_RECETTE_BUILD must be 0 or 1/);
});
