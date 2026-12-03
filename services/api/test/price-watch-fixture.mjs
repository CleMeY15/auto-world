// Two genuine public reads of the same synthetic listing, for the browser delivery test.
import assert from "node:assert/strict";
import { createSyntheticDescriptionHarness } from "@auto-world/synthetic-connector/demo";
import { createSyntheticDemoReadPortV2 } from "../demo/createSyntheticDemoReadPort.mjs";

const harness = createSyntheticDescriptionHarness({ initialTime: Date.now() - 2_000 });
const port = await createSyntheticDemoReadPortV2({ harness, nowMs: () => harness.time.clock.nowMs() });
const context = { requestId: `req_${"a".repeat(32)}`, signal: new globalThis.AbortController().signal };
assert.equal((await harness.run("descriptionBaseline")).status, "completed");
const projection = [...harness.storage.snapshot().projections.values()]
  .find((row) => row.sourceListingId === "publication-description-history");
assert.ok(projection);
const catalog = await port.catalog(context);
const baseline = await port.getListing(projection.listingId, context);
assert.equal((await harness.run("descriptionDelta", { mode: "incremental" })).status, "completed");
const delta = await port.getListing(projection.listingId, context);
for (const read of [baseline, delta, catalog]) assert.equal(read.success, true);
process.stdout.write(JSON.stringify({ baseline: baseline.data, delta: delta.data, catalog: catalog.data }));
