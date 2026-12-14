import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { URLSearchParams } from "node:url";
import { isParkingId } from "../.test-dist/src/catalogue/listing-id.js";
import { validName } from "../.test-dist/src/catalogue/saved-searches.js";

import { memberSearch } from "../.test-dist/src/catalogue/member-library.js";

test("member authority and catalogue agree on canonical names and applied queries", () => {
  const corpus = JSON.parse(readFileSync(new URL("../../../infra/private-web/test/member-criteria.json", import.meta.url), "utf8"));
  for (const [value, expected] of corpus.criteria)
    assert.equal(memberSearch(new URLSearchParams(value))?.criteria === value, expected, value);
  for (const [value, expected] of corpus.listingIds) assert.equal(isParkingId(value), expected, value);
  for (const [value, expected] of corpus.names) assert.equal(validName(value), expected);
});
