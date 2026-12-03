import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { parseSourceRegistry } from "@auto-world/source-registry";
import { assertSuccess } from "./helpers.mjs";

test("records the owner's Le Parking declaration in the disabled genesis revision", () => {
  const path = new URL("../data/src_leparking_fr.json", import.meta.url);
  const registry = assertSuccess(parseSourceRegistry(JSON.parse(readFileSync(path, "utf8"))));
  assert.equal(registry.sourceId, "src_leparking_fr");
  const [revision] = registry.revisions;
  assert.equal(revision.state, "disabled");
  assert.equal(revision.configuration.operations.deletionMode, "full_reconciliation");
  assert.equal(revision.configuration.legalStatus, "licensed_partner");
  assert.equal(revision.event.reasonRef, "reason_ads4all_owner_declaration_20261202");
});
