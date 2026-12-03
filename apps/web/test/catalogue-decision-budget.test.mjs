import assert from "node:assert/strict";
import { test } from "node:test";
import { budgetIdentity, budgetSummary, emptyBudget, estimatePosts, formatBudgetEuros, parseEstimate, publishedCents } from "../.test-dist/src/catalogue/decision-budget.js";

test("French and decimal-point estimates preserve cents including explicit zero", () => {
  for (const [raw, cents] of [["0", 0n], ["0,00", 0n], ["0.01", 1n], ["12,3", 1230n], ["123.45", 12345n], ["9999999,99", 999999999n]]) {
    assert.deepEqual(parseEstimate(raw), { kind: "estimated", cents });
  }
  assert.deepEqual(parseEstimate(""), { kind: "unknown" });
});
test("invalid, signed, grouped, nonfinite, overflowing and overlong input is never zero", () => {
  for (const raw of [" ", " 1", "1 ", "-1", "+1", "1e2", "NaN", "Infinity", "1,234", "1.", ".5", "1 000", "1\u202f000", "10000000", "9".repeat(500), "0x10", "１２"]) {
    assert.deepEqual(parseEstimate(raw), { kind: "invalid" }, raw);
  }
});
test("published source preserves the full admitted integer domain", () => {
  assert.equal(publishedCents(Number.MAX_SAFE_INTEGER), 9007199254740991n);
  for (const price of [null, -1, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) assert.equal(publishedCents(price), null);
  assert.equal(publishedCents(0), 0n);
  assert.equal(formatBudgetEuros(9007199254740991n), "90\u202f071\u202f992\u202f547\u202f409,91\u00a0€");
  assert.equal(formatBudgetEuros(1n), "0,01\u00a0€");
  assert.equal(formatBudgetEuros(0n), "0\u00a0€");
});
test("no invented subtotal with no amounts; source and estimates remain separate", () => {
  assert.deepEqual(budgetSummary(null, emptyBudget()), { published: null, estimated: null, estimatedCount: 0, unknownCount: 7, invalidCount: 0 });
  const draft = { ...emptyBudget(), seller: "0", transport: "1,01" };
  assert.deepEqual(budgetSummary(12345, draft), { published: 12345n, estimated: 101n, estimatedCount: 2, unknownCount: 4, invalidCount: 0 });
  assert.equal(budgetSummary(0, { ...emptyBudget(), seller: "0" }).estimated, 0n);
});
test("invalid edits remove the prior subtotal immediately; reset creates independent drafts", () => {
  const draft = { ...emptyBudget(), seller: "12,34", transport: "4" };
  assert.equal(budgetSummary(12345, draft).estimated, 1634n);
  draft.seller = "12,345";
  assert.equal(budgetSummary(12345, draft).estimated, null);
  assert.equal(budgetSummary(12345, draft).invalidCount, 1);
  draft.seller = "";
  assert.equal(budgetSummary(12345, draft).estimated, 400n);
  assert.equal(budgetSummary(12345, emptyBudget()).estimated, null);
});
test("all six estimates at bound sum exactly without changing published value", () => {
  const draft = Object.fromEntries(estimatePosts.map(post => [post.id, "9999999.99"]));
  const summary = budgetSummary(Number.MAX_SAFE_INTEGER, draft);
  assert.equal(summary.estimated, 5999999994n);
  assert.equal(summary.published, 9007199254740991n);
  assert.equal(summary.unknownCount, 0);
});
test("identity changes on offer, price including null/zero, and session", () => {
  const key = budgetIdentity("100", null, "a");
  for (const args of [["200", null, "a"], ["100", 0, "a"], ["100", null, "b"], ["100", null, null]]) assert.notEqual(budgetIdentity(...args), key);
  assert.equal(budgetIdentity("100", null, "a"), key);
});
