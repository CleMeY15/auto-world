import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { corpus } from "../corpus/listings.mjs";
import { evaluateCorpus, LATENCY_P95_BUDGET_MS, PRECISION_THRESHOLD } from "../scripts/evaluation.mjs";

test("the corpus holds at least 60 written listings with the required traps", () => {
  assert.ok(corpus.length >= 60, `${corpus.length} listings`);
  assert.equal(new Set(corpus.map((entry) => entry.id)).size, corpus.length);
  const languages = new Set(corpus.map((entry) => entry.language));
  for (const language of ["fr", "de", "en"]) assert.ok(languages.has(language));
  const traps = new Set(corpus.flatMap((entry) => entry.traps));
  for (const trap of ["struck_price", "other_vehicle_mileage", "fiscal_horsepower", "ambiguous_day_month", "promotional", "ai_instruction"]) {
    assert.ok(traps.has(trap), `missing trap ${trap}`);
  }
  for (const entry of corpus) {
    assert.equal(Object.keys(entry.expected).length, 11, `${entry.id} annotates every field`);
    assert.doesNotMatch(entry.text, /https?:\/\/(?!exemple\.invalid)/u, `${entry.id} must not point to a real site`);
  }
});

test("every extracted field reaches the precision threshold, with evidence and expected checks", () => {
  const report = evaluateCorpus({ repetitions: 5 });
  for (const field of report.fields) {
    assert.ok(field.extracted > 0, `${field.field} is exercised`);
    assert.ok(field.precision >= PRECISION_THRESHOLD, `${field.field} precision ${field.precision}`);
  }
  assert.deepEqual(report.missingChecks, []);
  assert.deepEqual(report.evidenceViolations, []);
  assert.ok(report.latency.p95 < LATENCY_P95_BUDGET_MS, `p95 ${report.latency.p95} ms`);
});

test("the versioned report matches the current precision table", () => {
  const report = evaluateCorpus({ repetitions: 1 });
  const markdown = readFileSync(new URL("../corpus/REPORT.md", import.meta.url), "utf8");
  for (const field of report.fields) {
    const row = `| ${field.field} | ${field.annotated} | ${field.extracted} | ${field.correct} | ${field.wrong} | ${field.abstained} |`;
    assert.ok(markdown.includes(row), `REPORT.md is stale for ${field.field}; run pnpm --filter @auto-world/listing-parser eval`);
  }
});
