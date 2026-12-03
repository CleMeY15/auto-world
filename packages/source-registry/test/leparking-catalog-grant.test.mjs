import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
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

test("Le Parking CLI prints the current grant and refuses an expired policy", () => {
  const script = fileURLToPath(new URL("../bin/leparking-catalog-grant.mjs", import.meta.url));
  function runAt(instant) {
    const clock = `Date = class extends Date { constructor(...args) { super(...(args.length ? args : [${JSON.stringify(instant)}])); } }`;
    const result = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(clock)}`, script], { encoding: "utf8" });
    assert.ifError(result.error);
    return result;
  }

  const allowed = runAt("2026-12-03T12:00:00.000Z");
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.deepEqual(JSON.parse(allowed.stdout), {
    valid_from: "2026-12-02T00:00:00.000Z",
    valid_until: "2027-12-03T00:00:00.000Z",
    seconds: 2592000,
  });

  const denied = runAt("2027-12-03T00:00:00.000Z");
  assert.equal(denied.status, 1);
  assert.equal(denied.stdout, "");
  assert.equal(denied.stderr, "");
});
