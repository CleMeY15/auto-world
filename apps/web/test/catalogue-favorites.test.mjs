import assert from "node:assert/strict";
import { test } from "node:test";
import { parkingPublication } from "../.test-dist/src/catalogue/reader.js";
import { comparedFavorite, favoriteIds, sharedComparisonIds, validScope } from "../.test-dist/src/catalogue/favorites.js";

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

test("comparison projects admitted facts only, keeping missing links and dates distinct", () => {
  const url = "https://www.leparking.fr/voiture-occasion-detail/exemple/0000000A.html";
  const observedAt = "2026-12-03T08:00:00Z";
  const row = { source_listing_id: "lp-0000000A", title: "Exemple", observed_at: observedAt,
    price_amount_minor: 0, old_price_minor: null, year: null, mileage_km: 0, images: [], detail_url: url };
  assert.deepEqual(comparedFavorite(parkingPublication(row), "0,00 €"), {
    id: row.source_listing_id, label: row.title, detailUrl: url, sourceUrl: url, observedAt,
    dateKind: "source_capture", priceMinor: 0, priceLabel: "0,00 €", year: null, km: 0, fuel: null,
  });
  const missing = parkingPublication({ ...row, detail_url: url.replace("0A.html", "0B.html") });
  assert.equal(comparedFavorite(missing, "0,00 €").sourceUrl, null);
  const exported = comparedFavorite({ ...missing, dateKind: "file_export" }, "0,00 €");
  assert.equal(exported.dateKind, "file_export");
  assert.equal(exported.observedAt, observedAt);
  assert.throws(() => parkingPublication({ ...row, observed_at: "unknown" }));
});
