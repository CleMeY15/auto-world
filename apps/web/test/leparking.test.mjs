import { readFileSync } from "node:fs";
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

import { parkingPublication } from "../.test-dist/src/catalogue/reader.js";
import { resultPageIds } from "../.test-dist/src/catalogue/result-page.js";

test("Le Parking validates each outbound destination independently", () => {
  const row = { source_listing_id: "lp-AAAAAAAA", original_url: "https://www.leparking.fr/tools/AAAAAAAA/0/D/P.html",
    price_amount_minor: null, old_price_minor: null, year: null, mileage_km: null, observed_at: "2026-12-03",
    title: "<img onerror=alert(1)>", images: ["javascript:alert(1)", "https://other.invalid/example",
      "https://img.leparking.fr/a/../b", "https://img.leparking.fr/a/%2e./b", "https://img.leparking.fr/x?<x>", "https://img.leparking.fr/a-b.jpg"] };
  for (const detail_url of ["javascript:alert(1)", "https://other.invalid/x", "https://www.leparking.fr/voiture-occasion-detail/x/BBBBBBBB.html"]) {
    const item = parkingPublication({ ...row, detail_url });
    assert.equal(item.parking.detailUrl, null);
    assert.deepEqual(item.photos, ["https://img.leparking.fr/a-b.jpg"]);
    assert.equal(item.label, row.title);
  }
  for (const [url, valid] of JSON.parse(readFileSync(new URL("./fixtures/parking-urls.json", import.meta.url), "utf8"))) {
    const item = parkingPublication({ ...row, source_listing_id: "lp-0000000A", detail_url: url });
    assert.equal(item.parking.detailUrl, valid ? url : null);
  }
  const prefix = "https://www.leparking.fr/voiture-occasion-detail/";
  for (const slug of ["..", "%2e", "%2F", "%zz", "x?", "x#", "."]) {
    assert.equal(parkingPublication({ ...row, detail_url: prefix + slug + "/AAAAAAAA.html" }).parking.detailUrl, null);
  }
  const detail_url = prefix + "citro%C3%ABn/c3-1.6/AAAAAAAA.html";
  assert.equal(parkingPublication({ ...row, detail_url, original_url: null }).parking.detailUrl, detail_url);
  assert.equal(resultPageIds("1,lp-AAAAAAAA", "lp-AAAAAAAA", 20), null);
});

test("Le Parking taxonomy labels round-trip through the member URL", () => {
  const criteria = { source: "leparking", brand: "Test/Brand", model: "(Série) 4×4" };
  const page = pageWindow(criteria);
  assert.deepEqual(Object.fromEntries(new URL(windowPath(page), "https://example.invalid").searchParams), criteria);
  assert.equal(pageWindow({ ...criteria, model: "é".repeat(100) }).model.length, 100);
  for (const model of ["<script>", "a\nb", "x".repeat(101)]) {
    assert.equal(pageWindow({ ...criteria, model }), null);
  }
});

test("aborting a member preview aborts the reader HTTP request", async (t) => {
  const { GET } = await import("../.test-dist/src/app/catalogue/apercu/route.js");
  const { default: http } = await import("node:http");
  const { EventEmitter } = await import("node:events");
  const previous = process.env;
  process.env = { ...previous, NODE_ENV: "production", AUTOFIND_PRIVATE_CATALOG: "1" };
  t.after(() => { process.env = previous; });
  let transportSignal;
  t.mock.method(http, "get", ({ signal }) => {
    transportSignal = signal;
    const transport = new EventEmitter();
    signal.addEventListener("abort", () => transport.emit("error", signal.reason), { once: true });
    return transport;
  });
  const controller = new globalThis.AbortController();
  const response = GET(new globalThis.Request("https://example.invalid/catalogue/apercu", {
    signal: controller.signal, headers: { "x-aw-favorites-scope": "a".repeat(64) },
  }));
  assert.equal(transportSignal.aborted, false);
  controller.abort();
  assert.equal(transportSignal.reason, controller.signal.reason);
  assert.equal((await response).status, 503);
});

test("locations use the validated ISO code even when a source label disagrees", () => {
  const row = { source_listing_id: "lp-AAAAAAAA", price_amount_minor: null, old_price_minor: null,
    year: null, mileage_km: null, observed_at: "2026-12-03", images: [], country_name: "France" };
  const known = parkingPublication({ ...row, country: "DE", region: "Sarre" }).parking;
  assert.equal(known.location, "Sarre · Allemagne");
  assert.deepEqual(known.facts, [["Pays", "Allemagne"], ["Région", "Sarre"]]);
  for (const country of ["ZZ", "", null]) {
    const unknown = parkingPublication({ ...row, country, region: " - " }).parking;
    assert.equal(unknown.location, "Pays non précisé");
    assert.deepEqual(unknown.facts, [["Pays", "Pays non précisé"]]);
  }
});
