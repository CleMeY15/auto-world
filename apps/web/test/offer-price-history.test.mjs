import assert from "node:assert/strict";
import test from "node:test";
import { readOfferHistory } from "../.test-dist/src/catalogue/offer-price-history.js";

const at = "2024-01-01T10:01:02.300000Z", expiresAt = "2026-01-01T10:01:02.000000Z";
const row = { at, dateKind: "source_capture", cents: 0 };
const data = { records: [row], expiresAt, truncated: false, id: "42" };
const read = input => readOfferHistory(input, "42", Date.UTC(2025, 0, 1));
test("closed history contracts preserve zero, null, exact cents and simultaneous evidence", () => {
  for (const cents of [0,null,1,Number.MAX_SAFE_INTEGER]) {
    const input = { ...data, records: [{ ...row, cents }, row] };
    assert.deepEqual(read(input), input);
  }
  for (const change of [{ id: "43" }, { extra: null }, { expiresAt: at }, { truncated: true }, { records: Array(51).fill(row) }]) {
    assert.throws(() => read({ ...data, ...change }));
  }
  for (const change of [{ dateKind: "sold" }, { cents: -1 }, { cents: "0" }, { cents: 1.1 },
    { at: expiresAt }, { at: "2024-02-31T10:00:00.000000Z" }, { digest: "private" }]) {
    assert.throws(() => read({ ...data, records: [{ ...row, ...change }] }));
  }
});
