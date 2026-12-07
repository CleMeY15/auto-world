import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { analyzeListing } from "@auto-world/listing-parser";
import { corpus } from "../corpus/listings.mjs";
import { analysisOptions, evaluateCorpus, evaluateCorpusPartitions, evaluateReviews, LATENCY_P95_BUDGET_MS, passesPrecision, renderReport } from "../scripts/evaluation.mjs";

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

test("annotated equipment lists produce no unconfirmed attributes", () => {
  const equipment = corpus.filter((entry) => entry.traps.includes("equipment_list"));
  assert.ok(equipment.length >= 8);
  for (const entry of equipment) {
    const { analysis } = analyzeListing(entry.text, analysisOptions());
    assert.deepEqual(analysis.suggestions, [], entry.id);
    for (const field of ["gearbox", "fuel", "body"]) assert.equal(analysis.fields[field], undefined, entry.id);
  }
});

const report = evaluateCorpus({ repetitions: 5 });
const partitions = evaluateCorpusPartitions({ repetitions: 5 });
const reviews = evaluateReviews({ repetitions: 5 });

test("declared precision and zero false prices hold separately across the corpus and each review partition", () => {
  assert.deepEqual(partitions.map((sample) => sample.listings), [8, 70]);
  assert.deepEqual(reviews.map((sample) => sample.listings), [5, 26, 9, 24, 12, 18, 15, 15, 30, 10]);
  for (const sample of [report, ...partitions, ...reviews]) {
    assert.ok(passesPrecision(sample), JSON.stringify(sample.errors));
    assert.deepEqual(sample.evidenceViolations, []);
    assert.ok(sample.latency.p95 < LATENCY_P95_BUDGET_MS, `p95 ${sample.latency.p95} ms`);
  }
  assert.ok(report.fields.every((field) => field.extracted > 0));
  assert.ok(reviews.every((sample) => sample.fields.some((field) => field.suggestionCorrect > 0)));
});

test("historical checks are suppressed only when they depend on unattributed values", () => {
  assert.deepEqual(report.missingChecks.map(({ id, check }) => [id, check]), [
    ["fr-09", "power_units_mismatch"],
    ["fr-17", "mileage_per_year_high"],
    ["fr-18", "mileage_per_year_low"],
    ["fr-19", "registration_outside_model_range"],
    ["fr-21", "conflicting_values"],
    ["en-09", "power_units_mismatch"],
  ]);
});

test("the versioned report matches the current per-sample tables", () => {
  const markdown = readFileSync(new URL("../corpus/REPORT.md", import.meta.url), "utf8");
  const tableLines = (value) => value.split("\n").filter((line) => line.startsWith("| ") || line.startsWith("## "));
  assert.deepEqual(tableLines(markdown), tableLines(renderReport(report, [...partitions, ...reviews], "test")));
});
