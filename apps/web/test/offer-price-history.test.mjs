import assert from "node:assert/strict";
import test from "node:test";
import { readOfferHistory, historyForClient, readVisibleOfferHistory } from "../.test-dist/src/catalogue/offer-price-history.js";

const at = "2024-01-01T10:01:02.300000Z", expiresAt = "2026-01-01T10:01:02.000000Z";
const row = { at, dateKind: "source_capture", cents: 0 };
const data = { records: [row], expiresAt, primaryPriceVerified: true, truncated: false, id: "42" };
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

test("server lifetime excludes expired proofs and client does not consult civil time", () => {
  const now = Date.parse(expiresAt) - 2000;
  const client = historyForClient(readOfferHistory(data, "42", now), now);
  assert.equal(client.validForMs, 2000);
  assert.equal("expiresAt" in client, false);
  assert.throws(() => historyForClient(data, now + 2000));
  const originalNow = Date.now;
  try {
    for (const offset of [-3600000, 3600000]) {
      Date.now = () => now + offset;
      assert.deepEqual(readVisibleOfferHistory(client, "42"), client);
    }
  } finally { Date.now = originalNow; }
  for (const validForMs of [0, -1, 0.1, 2_000_000_001, Number.POSITIVE_INFINITY, "2000"]) {
    assert.throws(() => readVisibleOfferHistory({ ...client, validForMs }, "42"));
  }
  assert.throws(() => readVisibleOfferHistory({ ...client, expiresAt }, "42"));
});
