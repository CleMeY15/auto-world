import assert from "node:assert/strict";
import { test } from "node:test";
import { pageWindow } from "../.test-dist/src/catalogue/reader.js";
import { memberSearchPath } from "../.test-dist/src/catalogue/search-share.js";

test("shared searches retain accepted criteria and reset the page window", () => {
  const criteria = { brand: "Citroën", q: "//other.test/?q=A&B #", sort: "price-asc", model: "C3",
    fuel: "Essence", hasPhotos: "1", priceMin: "0", priceMax: "04500", doors: "5" };
  const window = pageWindow({ ...criteria, html: "1", limit: "1", after: "price-asc~0~1", trail: "first" });
  const url = new URL(memberSearchPath(window), "https://member.example");
  assert.equal(url.origin + url.pathname + url.hash, "https://member.example/catalogue");
  assert.deepEqual(Object.fromEntries(url.searchParams), { ...criteria, priceMax: "4500" });
  assert.equal(memberSearchPath(pageWindow({html: "1", after: "12", limit: "3"})), "/catalogue");
});
