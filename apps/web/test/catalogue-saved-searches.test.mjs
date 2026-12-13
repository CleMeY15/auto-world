import { test } from "node:test";
import { URLSearchParams } from "node:url";
import assert from "node:assert/strict";
import { appliedSearch, maxSearches, readSearches, searchPrefix, validName } from "../.test-dist/src/catalogue/saved-searches.js";

const parse = query => appliedSearch(new URLSearchParams(query));
test("saves only applied criteria and sort, regardless of window or parameter order", () => {
  assert.deepEqual(parse("limit=1&after=price-asc~0~1&trail=first&html=1&priceMin=000&sort=price-asc&brand=Test"), {
    criteria: "sort=price-asc&brand=Test&priceMin=0", name: "Test",
  });
  for (const query of ["after=42", "sort=default&html=1", "q=x&q=y", "brand=Test&unknown=secret", "model=X", "priceMin=10&priceMax=9"]) {
    assert.equal(parse(query), null, query);
  }
});

test("short labels and canonical bounded rows survive storage round trip", () => {
  const row = parse("q=" + "é".repeat(80));
  assert.ok(validName(row.name));
  const read = value => readSearches({ getItem(key) {
    assert.equal(key, searchPrefix + "scope"); return value;
  } }, "scope");
  assert.deepEqual(read(null), []);
  assert.deepEqual(read(JSON.stringify([row])), [row]);
  for (const rows of [[row, row], [{...row, photo:"snapshot"}], [{...row, criteria:"https://outside.test"}],
    [{...row, criteria:"brand=Test&after=42"}], [{...row, criteria:"priceMin=000"}], [{...row, name:""}],
    Array.from({ length: maxSearches + 1 }, (_, i) => parse("q=" + i)), {}, null]) {
    assert.throws(() => read(JSON.stringify(rows)));
  }
  assert.throws(() => read("{"));
});

test("country selections round trip as repeated ISO codes in a member search", () => {
  const criteria = "source=leparking&pays=DE&pays=FR&brand=Renault&priceMax=15000";
  assert.equal(parse("brand=Renault&pays=FR&source=leparking&priceMax=15000&pays=DE").criteria, criteria);
  assert.equal(parse(criteria).criteria, criteria);
  for (const invalid of ["pays=fr", "pays=ZZ", "pays=", "pays=DE&pays=DE", "pays=FR%27"]) {
    assert.equal(parse("source=leparking&" + invalid), null);
  }
  assert.equal(parse("pays=FR"), null);
});
