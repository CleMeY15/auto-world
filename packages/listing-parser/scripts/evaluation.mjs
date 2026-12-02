import { performance } from "node:perf_hooks";

import {
  analyzeListing,
  SYNTHETIC_LISTING_TAXONOMY,
  SYNTHETIC_MODEL_YEAR_RANGES,
} from "@auto-world/listing-parser";

import { CORPUS_REFERENCE, corpus } from "../corpus/listings.mjs";

export const PRECISION_THRESHOLD = 0.95;
export const LATENCY_P95_BUDGET_MS = 50;

export const EVALUATED_FIELDS = ["make", "model", "registration", "mileage", "price", "fuel", "gearbox", "powerKw", "body", "country", "postalCode"];

export function analysisOptions() {
  return { reference: CORPUS_REFERENCE, taxonomy: SYNTHETIC_LISTING_TAXONOMY, modelYearRanges: SYNTHETIC_MODEL_YEAR_RANGES };
}

/** Projects parser output onto the annotation format. */
export function project(analysis) {
  const { fields } = analysis;
  return {
    make: fields.make?.value.makeId ?? null,
    model: fields.model?.value.modelId ?? null,
    registration: fields.registration
      ? { year: fields.registration.value.year, ...(fields.registration.value.month === undefined ? {} : { month: fields.registration.value.month }) }
      : null,
    mileage: fields.mileage ? [fields.mileage.value.declared.amount, fields.mileage.value.declared.unit] : null,
    price: fields.price ? [fields.price.value.amountMinor, fields.price.value.currency] : null,
    fuel: fields.fuel?.value ?? null,
    gearbox: fields.gearbox?.value ?? null,
    powerKw: fields.power?.value.kw ?? null,
    body: fields.body?.value ?? null,
    country: fields.country?.value ?? null,
    postalCode: fields.postalCode?.value ?? null,
  };
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

export function evaluateCorpus({ repetitions = 20 } = {}) {
  const options = analysisOptions();
  const metrics = Object.fromEntries(EVALUATED_FIELDS.map((field) => [field, { correct: 0, wrong: 0, abstained: 0, annotated: 0, falseFromNull: 0 }]));
  const errors = [];
  const missingChecks = [];
  const evidenceViolations = [];
  for (const entry of corpus) {
    const result = analyzeListing(entry.text, options);
    if (result.status !== "analyzed") throw new Error(`${entry.id}: not analyzed (${result.status})`);
    const { analysis } = result;
    const actual = project(analysis);
    for (const field of EVALUATED_FIELDS) {
      const expected = entry.expected[field];
      const value = actual[field];
      const metric = metrics[field];
      if (expected !== null) metric.annotated++;
      if (value === null) {
        if (expected !== null) metric.abstained++;
        continue;
      }
      if (same(value, expected)) metric.correct++;
      else {
        metric.wrong++;
        if (expected === null) metric.falseFromNull++;
        errors.push({ id: entry.id, field, expected, actual: value });
      }
    }
    const checkIds = new Set(analysis.checks.map((check) => check.id));
    for (const id of entry.expectedChecks ?? []) {
      if (!checkIds.has(id)) missingChecks.push({ id: entry.id, check: id, actual: [...checkIds] });
    }
    for (const field of Object.values(analysis.fields)) {
      for (const span of field.evidence) {
        if (span.source !== "listing" || analysis.normalizedText.slice(span.start, span.end) !== span.excerpt || span.excerpt.trim() === "") {
          evidenceViolations.push({ id: entry.id, field: field.field });
        }
      }
    }
  }

  // Latency: every corpus listing, several passes, after one warm-up pass.
  for (const entry of corpus) analyzeListing(entry.text, options);
  const durations = [];
  for (let pass = 0; pass < repetitions; pass++) {
    for (const entry of corpus) {
      const start = performance.now();
      analyzeListing(entry.text, options);
      durations.push(performance.now() - start);
    }
  }

  const fields = EVALUATED_FIELDS.map((field) => {
    const metric = metrics[field];
    const extracted = metric.correct + metric.wrong;
    return {
      field,
      ...metric,
      extracted,
      precision: extracted === 0 ? null : metric.correct / extracted,
      coverage: metric.annotated === 0 ? null : metric.correct / metric.annotated,
    };
  });
  return {
    listings: corpus.length,
    languages: corpus.reduce((counts, entry) => ({ ...counts, [entry.language]: (counts[entry.language] ?? 0) + 1 }), {}),
    traps: [...new Set(corpus.flatMap((entry) => entry.traps))].sort(),
    fields,
    errors,
    missingChecks,
    evidenceViolations,
    latency: {
      samples: durations.length,
      p50: percentile(durations, 50),
      p95: percentile(durations, 95),
      max: Math.max(...durations),
    },
  };
}

const format = (value) => value === null ? "—" : value.toFixed(3);

export function renderReport(report, environment) {
  const lines = [
    "# Rapport d'évaluation — @auto-world/listing-parser",
    "",
    `Généré par \`pnpm --filter @auto-world/listing-parser eval\` (${environment}). Référence d'âge : décembre 2026.`,
    "",
    `Corpus : ${report.listings} annonces rédigées pour l'évaluation (${Object.entries(report.languages).map(([language, count]) => `${language} ${count}`).join(", ")}), marques et modèles fictifs, aucune annonce réelle.`,
    "",
    "Précision = valeurs exactes / valeurs extraites. Couverture = valeurs exactes / valeurs annotées. Une abstention n'est jamais comptée comme une erreur de précision.",
    "",
    "| Champ | Annotées | Extraites | Exactes | Fausses | Abstentions | Précision | Couverture |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...report.fields.map((item) => `| ${item.field} | ${item.annotated} | ${item.extracted} | ${item.correct} | ${item.wrong} | ${item.abstained} | ${format(item.precision)} | ${format(item.coverage)} |`),
    "",
    `Seuil de précision par champ : ${PRECISION_THRESHOLD}. Champs sous le seuil : ${report.fields.filter((item) => item.precision !== null && item.precision < PRECISION_THRESHOLD).map((item) => item.field).join(", ") || "aucun"}.`,
    "",
    `Contrôles « À vérifier » attendus et absents : ${report.missingChecks.length}. Extraits justificatifs incohérents : ${report.evidenceViolations.length}.`,
    "",
    `Latence de l'analyse (Node ${process.version}, ${report.latency.samples} analyses) : p50 ${report.latency.p50.toFixed(2)} ms, p95 ${report.latency.p95.toFixed(2)} ms, max ${report.latency.max.toFixed(2)} ms. Budget p95 : ${LATENCY_P95_BUDGET_MS} ms.`,
    "",
    "## Écarts",
    "",
    ...(report.errors.length === 0
      ? ["Aucune valeur fausse."]
      : report.errors.map((error) => `- ${error.id} · ${error.field} : attendu ${JSON.stringify(error.expected)}, obtenu ${JSON.stringify(error.actual)}`)),
    "",
    "## Pièges couverts",
    "",
    report.traps.map((trap) => `\`${trap}\``).join(", "),
    "",
  ];
  return lines.join("\n");
}
