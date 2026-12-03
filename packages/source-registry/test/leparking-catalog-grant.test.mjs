import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { catalogGrant } from "../bin/leparking-catalog-grant.mjs";

test("Le Parking requires the current consumer grant for referenced media", async () => {
  const document = JSON.parse(await readFile(new URL("../data/private-catalog/src_leparking_fr.json", import.meta.url)));
  const now = "2026-12-03T02:00:00.000Z";
  const allowed = catalogGrant(document, now);
  assert.ok(allowed.seconds > 0);
  assert.equal(catalogGrant(document, allowed.valid_until), null);
  assert.equal(catalogGrant({ ...document, sourceId: "src_other" }, now), null);
  assert.equal(catalogGrant({ ...document, revisions: document.revisions.slice(0, -1) }, now), null);
});
