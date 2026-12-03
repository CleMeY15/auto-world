import { test } from "node:test";
import assert from "node:assert/strict";
import { favoriteIds, sharedComparisonIds } from "../.test-dist/src/catalogue/favorites.js";
import { documentId, parkingId } from "../.test-dist/src/catalogue/listing-id.js";
import { appliedSearch } from "../.test-dist/src/catalogue/saved-searches.js";
import { pageWindow, windowPath } from "../.test-dist/src/catalogue/window.js";

test("private numeric document paths retain source identity across member features", () => {
  for (const id of ["lp-00000000","lp-ABCD1234","lp-ZZZZZZZZ"]) {
    assert.equal(parkingId(documentId(id)), id);
    const ids = ["1", id];
    assert.equal(favoriteIds(ids), true);
    assert.deepEqual(sharedComparisonIds(ids.join(",")), ids);
    const window = pageWindow({ source: "leparking", after: id, q: "Clio" });
    assert.equal(pageWindow({ after: id }), null);
    assert.equal(pageWindow({ source: "leparking", after: "1" }), null);
    const criteria = new URL(windowPath(window, id), "https://example.invalid").searchParams;
    assert.equal(appliedSearch(criteria).criteria, "source=leparking&q=Clio");
  }
});
