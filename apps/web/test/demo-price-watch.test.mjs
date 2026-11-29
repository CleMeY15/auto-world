import assert from "node:assert/strict";
import test from "node:test";
import { parseWatchThreshold, readWatchPrices } from "../.test-dist/src/demo/price-watch.js";

const threshold = parseWatchThreshold("16500", "EUR");
const price = (day, amountMinor, currency = "EUR", id = day) => ({
  field: "price", evidenceId: String(id), value: { currency, amountMinor }, observedAt: `2026-10-0${day}T10:00:00.000Z`,
});
const start = price(2, 1_650_000);
const below = price(3, 1_640_000);
function read(evidence, availability = "active") {
  return readWatchPrices({ evidence, availability }, { threshold, start });
}

test("exact minor units follow currency precision and safe integer limits", () => {
  assert.equal(parseWatchThreshold("90071992547409,91", "EUR").amountMinor, Number.MAX_SAFE_INTEGER);
  assert.equal(parseWatchThreshold("90071992547409,92", "EUR"), undefined);
  assert.equal(parseWatchThreshold("16.5", "EUR").amountMinor, 1650);
  assert.equal(parseWatchThreshold("16", "JPY").amountMinor, 16);
  for (const value of ["", "0", "1e6", "-1", "0,001", "16.0"]) assert.equal(parseWatchThreshold(value, "JPY"), undefined);
});

test("equality qualifies only at the earlier endpoint and a replay presents one identical pair", () => {
  const above = price(1, 1_660_000);
  assert.equal(read([above, start]).crossing, undefined);
  const evidence = [above, start, below, price(4, 1_630_000)];
  assert.equal(read([below]).crossing, undefined);
  assert.equal(read([price(2, 1_690_000, "EUR", "replacement"), below]).crossing, undefined);
  assert.deepEqual(read(evidence).crossing, { previous: start, current: below });
  assert.deepEqual(read(globalThis.structuredClone(evidence)), read(evidence));
  assert.equal(read([price(1, 1_700_000), price(2, 1_600_000)]).crossing, undefined);
  assert.equal(read([start, below, price(4, 1_700_000), price(5, 1_640_000)]).crossing.current.evidenceId, "5");
});

test("a corroborating observation preserves the original activation in either order", () => {
  const corroboration = price(2, start.value.amountMinor, "EUR", "corroborating");
  for (const group of [[start, corroboration], [corroboration, start]]) {
    assert.deepEqual(read([...group, below]).crossing, { previous: start, current: below });
    assert.equal(read([...group, price(2, 1_680_000, "EUR", "disputed"), below]).crossing, undefined);
  }
  assert.equal(read([corroboration, below]).crossing, undefined);
  assert.equal(read([price(2, 1_680_000, "EUR", start.evidenceId), below]).crossing, undefined);
});

test("unknown, ended, different currencies and contradictory instants never bridge endpoints", () => {
  for (const availability of ["withdrawn", "deleted", "missing"]) assert.equal(read([start, below], availability).crossing, undefined);
  assert.equal(read([]).latest, undefined);
  assert.equal(readWatchPrices(undefined, { threshold, start }).crossing, undefined);
  assert.equal(read([start, price(3, 1_720_000, "JPY"), price(4, 1_640_000)]).crossing, undefined);
  assert.equal(read([start, below, price(3, 1_700_000, "EUR", "tie")]).latest, undefined);
  assert.equal(read([start, price(2, 1_600_000, "EUR", "conflict"), below]).crossing, undefined);
});
