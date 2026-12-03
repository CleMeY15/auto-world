import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { catalogGrant } from "../bin/leparking-catalog-grant.mjs";

test("Le Parking requires the current consumer grant for referenced media", async () => {
  const document = JSON.parse(await readFile(new URL("../data/private-catalog/src_leparking_fr.json", import.meta.url)));
  const now = "2026-12-03T02:00:00.000Z";
  const allowed = catalogGrant(document, now);
  assert.equal(allowed.seconds, 30 * 86400);
  assert.equal(allowed.valid_until, "2027-12-03T00:00:00.000Z");
  assert.deepEqual(catalogGrant(document, "2027-06-03T02:00:00.000Z"), allowed);
  assert.equal(catalogGrant(document, allowed.valid_until), null);
  assert.equal(catalogGrant({ ...document, sourceId: "src_other" }, now), null);
  assert.equal(catalogGrant({ ...document, revisions: document.revisions.slice(0, -1) }, now), null);
});
