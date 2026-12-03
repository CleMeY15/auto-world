import assert from "node:assert/strict";
import { test } from "node:test";
import { favoriteIds, sharedComparisonIds, validScope } from "../.test-dist/src/catalogue/favorites.js";

test("private favorites accept only bounded unique reader IDs", () => {
  assert(favoriteIds([]));
  assert(favoriteIds(Array.from({length:12}, (_, i) => String(i + 1))));
  for (const value of [null, {}, [0], ["01"], ["100", "100"], ["9".repeat(21)], [{id:"100"}],
    Array.from({length:13}, (_, i) => String(i + 1))]) assert.equal(favoriteIds(value), false);
});
test("private favorites need a complete gateway scope", () => {
  assert(validScope("ab".repeat(32)));
  for (const value of [null, "", "a".repeat(32), "x".repeat(64)]) assert.equal(validScope(value), false);
});

test("member comparison links carry only two or three ordered distinct listing IDs", () => {
  const max = "9".repeat(20);
  assert.deepEqual(sharedComparisonIds("2,1"), ["2", "1"]);
  assert.deepEqual(sharedComparisonIds([max, "8".repeat(20), "7".repeat(20)].join(",")), [max, "8".repeat(20), "7".repeat(20)]);
  for (const raw of [undefined, ["1,2"], "", "1", "1,2,3,4", "2,2", "1,", "1,02", "3,-2", "1,2.0",
    "3, 2", "3,2\n", "1%2C2", max + "0,1", "1,2&scope=other"]) assert.equal(sharedComparisonIds(raw), null);
});
