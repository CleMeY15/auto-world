import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateBudget, example, formatMoney } from "../.test-dist/src/demo/bid-budget.js";

const noFees = { transport: "0", insurance: "0.00", importation: "0,00", registration: "0" };

test("lot USD-01 v1 includes commission before exchange and adds the four quotes once", () => {
  const result = calculateBudget(example);
  assert.equal(result.kind, "ready");
  assert.equal(result.fees, 55000n);
  assert.deepEqual(result.current, { bid: 1000000n, commission: 50000n, subtotal: 1050000n, converted: 945000n, total: 1000000n });
  assert.equal(result.next.bid, 1010000n);
  assert.equal(result.next.total, 1009450n);
  assert.equal(formatMoney(result.next.total, "EUR"), "10\u202f094,50 EUR");
});

test("one cent either side of a step, including the first positive step", () => {
  for (const [budget, bid] of [["9999,99", 990000n], ["10000.01", 1000000n], ["10094,49", 1000000n], ["10094,50", 1010000n]]) {
    assert.equal(calculateBudget({ ...example, budget }).current.bid, bid);
  }
  for (const budget of ["0", "93", "94,49"]) {
    const result = calculateBudget({ ...noFees, budget });
    assert.equal(result.kind, "insufficient");
    assert.equal(result.first.total, 9450n);
  }
  assert.equal(calculateBudget({ ...noFees, budget: "94.50" }).current.total, 9450n);
  assert.equal(calculateBudget({ ...example, budget: "500" }).kind, "insufficient");
  assert.equal(calculateBudget({ ...noFees, budget: "94,51", insurance: "0,01" }).current.total, 9451n);
});

test("all missing and invalid amounts are identified together, including malformed or oversized numbers", () => {
  for (const value of ["-1", "+2", "1e3", "0.001", "1,", ".5", "NaN", "Infinity", "1 000", "1000000000000", "9".repeat(10000)]) {
    const result = calculateBudget({ ...example, budget: value, insurance: "  ", registration: "" });
    assert.equal(result.kind, "invalid");
    assert.deepEqual(Object.keys(result.errors), ["budget", "insurance", "registration"]);
    assert.notEqual(result.errors.budget, result.errors.insurance);
    assert.equal(result.current, undefined);
  }
});

test("largest admissible amount and its over-budget successor remain exact", () => {
  const result = calculateBudget({ ...noFees, budget: "999999999999.99" });
  const budget = 99999999999999n;
  assert.equal(result.current.bid, (budget / 9450n) * 10000n);
  assert.ok(result.current.total <= budget && budget < result.next.total);
  assert.equal(result.next.total - result.current.total, 9450n);
});
