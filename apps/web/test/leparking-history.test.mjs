import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import http from "node:http";
import { Readable } from "node:stream";
import { test } from "node:test";
import { GET } from "../.test-dist/src/app/catalogue/apercu/route.js";
import { historySummary, isPriceHistory, observedPrice } from "../.test-dist/src/catalogue/price-history.js";
import { parkingHistory } from "./fixtures/private-catalog.mjs";

test("history only accepts the bounded series of distinct price changes, including null", () => {
  const valid = parkingHistory();
  for (const prices of [[null], [1], [1, null, 1], [null, 1, null], [2, 1, 2]]) {
    assert.ok(isPriceHistory(parkingHistory(prices)));
  }
  const fifty = Array.from({ length: 50 }, (_, index) => index + 1);
  assert.ok(isPriceHistory(parkingHistory(fifty, true)));
  assert.ok(isPriceHistory(parkingHistory(fifty, false)));
  for (const invalid of [null, [], {}, parkingHistory([], true), parkingHistory([...fifty, 51]),
    { ...valid, truncated: 1 }, { ...valid, truncated: true }, { ...valid, seller: "private" },
    { ...valid, points: [null] }, { ...valid, points: [{ ...valid.points[0], old_price_eur: 1 }] },
    parkingHistory([1, 1]), parkingHistory([null, null]), parkingHistory([1, 2, 2])]) {
    assert.equal(isPriceHistory(invalid), false);
  }
  for (const price of [0, -1, 1.1, "100", undefined, false, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(isPriceHistory(parkingHistory([price])), false);
  }
});

test("an empty history retains the listing window and has no price summary or truncation", () => {
  const empty = parkingHistory([]);
  assert.ok(isPriceHistory(empty));
  assert.equal(historySummary(empty, assert.fail), "Aucun changement de prix relevé par AutoFindex.");
  assert.equal(isPriceHistory({ ...empty, first_seen: null }), false);
  assert.equal(isPriceHistory({ ...empty, last_seen: null }), false);
  assert.equal(isPriceHistory({ ...empty, first_seen: empty.last_seen, last_seen: empty.first_seen }), false);
});

test("history requires calendar-valid UTC instants, strictly increasing to the microsecond within the listing window", () => {
  const valid = parkingHistory();
  const first = "2026-12-02T08:00:00.000001+00:00";
  const second = "2026-12-02T08:00:00.000002Z";
  const withDates = (...dates) => ({ ...valid, points: dates.map((observed_at, i) => ({ observed_at, price_eur: i + 1 })) });
  assert.ok(isPriceHistory(withDates(first, second)));
  for (const item of [withDates(second, first), withDates(first, first.replace("+00:00", "Z")),
    withDates("2026-12-01T23:59:59Z"), withDates("2027-01-01T00:00:00Z"),
    { ...valid, first_seen: second }, { ...valid, last_seen: first }]) assert.equal(isPriceHistory(item), false);
  for (const bad of [null, "2026-12-02", "2026-12-02T08:00:00", "2026-12-02T08:00:00+01:00",
    "2026-12-02T24:00:00Z", "2026-02-30T00:00:00Z", "2026-12-02T08:00:00.1234567Z"]) {
    assert.equal(isPriceHistory(withDates(bad)), false);
    assert.equal(isPriceHistory({ ...valid, first_seen: bad }), false);
    assert.equal(isPriceHistory({ ...valid, last_seen: bad }), false);
  }
});

test("summary uses the retained endpoints in whole euros, never the listing dates or a seller price", () => {
  const summary = prices => historySummary(parkingHistory(prices), date => date.slice(11, 16));
  assert.equal(summary([18900]), "Prix inchangé depuis le 08:00");
  assert.equal(summary([null]), "Prix non renseigné depuis le 08:00");
  assert.equal(summary([18900, 19300, 17500]), "Baisse de 1 400 € depuis le 08:00");
  assert.equal(summary([17500, null, 18900]), "Hausse de 1 400 € depuis le 08:00");
  assert.equal(summary([1, 2, 1]), "Retour au prix du 08:00");
  for (const prices of [[null, 100], [100, null], [null, 100, null]]) assert.equal(summary(prices), "Variation totale inconnue");
  assert.equal(observedPrice(null), "Prix non renseigné");
  assert.equal(observedPrice(Number.MAX_SAFE_INTEGER), "9 007 199 254 740 991 €");
});

const query = "facet=historique&id=lp-ABCD1234";
function relay(t) {
  const saved = process.env;
  process.env = { ...saved, NODE_ENV: "production", AUTOFIND_PRIVATE_CATALOG: "1", AUTOFIND_PRICE_HISTORY: "1" };
  t.after(() => { process.env = saved; });
  const reader = { paths: [], status: 200, body: parkingHistory(), signal: null };
  t.mock.method(http, "get", ({ path, signal }, respond) => {
    reader.paths.push(path);
    reader.signal = signal;
    const transport = new EventEmitter();
    if (reader.status === "pending") signal.addEventListener("abort", () => transport.emit("error", signal.reason));
    else respond(Object.assign(Readable.from([Buffer.from(JSON.stringify(reader.body))]), {
      statusCode: reader.status, headers: { "content-type": "application/json" },
    }));
    return transport;
  });
  async function get(status, search = query, scope = "a".repeat(64), signal) {
    const response = await GET(new globalThis.Request("https://example.invalid/catalogue/apercu?" + search, {
      headers: { "x-aw-favorites-scope": scope }, signal,
    }));
    assert.equal(response.status, status, search);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    return response;
  }
  return { reader, get };
}

test("disabled, unauthenticated and malformed requests cannot reach the reader", async t => {
  const { reader, get } = relay(t);
  await get(403, query, "");
  await get(403, query, "invalid");
  process.env.AUTOFIND_PRIVATE_CATALOG = "0";
  await get(403);
  process.env.AUTOFIND_PRIVATE_CATALOG = "1";
  for (const id of ["", "42", "lp-abcdefgh", "lp-1234567", "lp-123456789", "lp-ABCD1234%2F", "lp-ABCD1234%0A"]) {
    await get(400, "facet=historique&id=" + id);
  }
  for (const search of ["facet=historique", query + "&id=lp-ABCD1234", query + "&facet=historique",
    query + "&facet=models", query + "&q=", query + "&source=leparking"]) await get(400, search);
  process.env.AUTOFIND_PRICE_HISTORY = "true";
  await get(404);
  delete process.env.AUTOFIND_PRICE_HISTORY;
  await get(404);
  assert.deepEqual(reader.paths, []);
});

test("authenticated history relay preserves the reader path and 404, fails closed on invalid data and aborts", async t => {
  const { reader, get } = relay(t);
  assert.deepEqual(await (await get(200)).json(), reader.body);
  assert.deepEqual(reader.paths, ["/internal/leparking/lp-ABCD1234/historique"]);
  reader.body = parkingHistory([]);
  assert.deepEqual(await (await get(200)).json(), reader.body);
  reader.body = { ...reader.body, old_price_eur: 999 };
  assert.equal(await (await get(503)).text(), "");
  reader.status = 404;
  await get(404);
  reader.status = 503;
  await get(503);
  reader.status = "pending";
  const controller = new globalThis.AbortController();
  const pending = get(503, query, undefined, controller.signal);
  assert.equal(reader.signal.aborted, false);
  controller.abort();
  assert.equal(reader.signal.reason, controller.signal.reason);
  await pending;
});

test("count and model previews keep their existing contracts with or without history", async t => {
  const { reader, get } = relay(t);
  for (const enabled of ["0", "1"]) {
    process.env.AUTOFIND_PRICE_HISTORY = enabled;
    reader.body = { count: 18, capped: false };
    assert.deepEqual(await (await get(200, "q=Clio")).json(), reader.body);
    reader.body = { models: ["208"] };
    assert.deepEqual(await (await get(200, "facet=models&brand=Peugeot")).json(), reader.body);
    await get(400, "facet=models&brand=Peugeot&facet=models");
    await get(400, "facet=models");
    await get(400, "facet=models&brand=Peugeot&id=lp-ABCD1234");
    assert.deepEqual(reader.paths.splice(0), ["/internal/leparking/count?q=Clio", "/internal/leparking/models?brand=Peugeot"]);
  }
});
