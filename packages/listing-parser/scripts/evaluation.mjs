import { readFileSync } from "node:fs";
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

function reviewProjection(field, value, format) {
  switch (field) {
    case "make":
    case "model": return value.label;
    case "registration": {
      if ((format === "d" || format === "e")) return `${value.year}-${value.month}`;
      const month = value.month === undefined ? "" : String(value.month).padStart(2, "0");
      return format === "b"
        ? `${value.year}/${month}${value.kind === "first_registration" ? "" : value.kind}`
        : `${value.year}${month ? `-${month}` : ""}`;
    }
    case "powerKw": return `${value.kw}${format === "b" ? "kW" : ""}`;
    case "mileage": return `${value.km}${format === "b" ? "km" : ""}`;
    case "postalCode": return format === "b" ? `#${value}` : value;
    case "price": return value.currency + (value.amountMinor / (value.currency === "KRW" ? 1 : 100));
    default: return value;
  }
}

function reviewBField(token) {
  if (/^(Fictiva|Synthetica|Exemplar|Imaginaut)$/u.test(token)) return "make";
  if (token.startsWith("#")) return "postalCode";
  if (/^(GB|FR|DE)$/u.test(token)) return "country";
  if (/^(GBP|EUR)/u.test(token)) return "price";
  if (token.endsWith("km")) return "mileage";
  if (token.endsWith("kW")) return "powerKw";
  if (token.includes("/")) return "registration";
  if (/^(manual|automatic)$/u.test(token)) return "gearbox";
  if (/^(petrol|electric|diesel)$/u.test(token)) return "fuel";
  return /^[a-z]/u.test(token) ? "body" : "model";
}

const GOLDS = {
  a: "review-astra-2026-12-02.tsv",
  b: "review-astra-2026-12-02-b.txt",
  c: "review-astra-2026-12-02-c.tsv",
  d: "review-astra-2026-12-02-d.txt",
  e: "review-astra-2026-12-02-e.txt",
};

// D and E use the reviewer's explicit split. The earlier untagged samples are
// classified by content: competing vehicles, unrelated specifications, finance,
// prior prices, negation, and quoted or hostile text are stress cases.
function isOrdinary(format, id) {
  if (format === "a") return ["FR01", "DE01", "DE06", "EN01", "EN10"].includes(id);
  const number = Number(/\d+$/u.exec(id)[0]);
  if (format === "b") return number <= 9;
  if (format === "c") return number <= 3 || number === 10;
  return format === "d" ? number <= 5 : !id.startsWith("T");
}

function readReview(format) {
  const source = readFileSync(new URL(`../corpus/${GOLDS[format]}`, import.meta.url), "utf8");
  return source.trimEnd().split("\n").map((row, index) => {
    const [id, text, gold = ""] = format === "b" ? [`B${index + 1}`, ...row.split("|")] : row.split("|");
    const tokens = gold === "-" ? [] : gold.trim().split((format === "d" || format === "e") ? ";" : /\s+/u).filter(Boolean);
    const expected = Object.fromEntries(tokens.map((token) => {
      if (format === "b") return [reviewBField(token), token];
      const [field, value] = token.split("=");
      return [field === "power" ? "powerKw" : field, value];
    }));
    return { id, text: (format === "d" || format === "e") ? text.replaceAll("\\n", "\n") : text, expected, ordinary: isOrdinary(format, id) };
  });
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

export function evaluateCorpus({ repetitions = 20 } = {}) {
  return { name: "Corpus du dépôt", ordinary: true, ...evaluate(corpus, undefined, repetitions) };
}

export function evaluateCorpusPartitions({ repetitions = 20 } = {}) {
  return [true, false].map((ordinary) => ({
    name: "Corpus du dépôt",
    ordinary,
    ...evaluate(corpus.filter((entry) => (entry.traps.length === 0) === ordinary), undefined, repetitions),
  }));
}

export function evaluateReviews({ repetitions = 20 } = {}) {
  return Object.keys(GOLDS).flatMap((format) => {
    const entries = readReview(format);
    return [true, false].map((ordinary) => ({
      name: `Revue Astra ${format.toUpperCase()}`,
      ordinary,
      ...evaluate(entries.filter((entry) => entry.ordinary === ordinary), format, repetitions),
    }));
  });
}

function evaluate(entries, format, repetitions) {
  const options = analysisOptions();
  const metrics = Object.fromEntries(EVALUATED_FIELDS.map((field) => [field, { correct: 0, wrong: 0, annotated: 0, suggestionCorrect: 0 }]));
  const errors = [];
  const missingChecks = [];
  const evidenceViolations = [];
  let suggested = 0;
  let irrelevantSuggestions = 0;
  for (const entry of entries) {
    const result = analyzeListing(entry.text, options);
    if (result.status !== "analyzed") throw new Error(`${entry.id}: not analyzed (${result.status})`);
    const { analysis } = result;
    const actual = format === undefined ? project(analysis) : undefined;
    const projectSuggestion = (suggestion, field) => format === undefined
      ? project({ fields: { [suggestion.field]: suggestion } })[field]
      : reviewProjection(field, suggestion.value, format);
    for (const suggestion of analysis.suggestions) {
      suggested++;
      const field = suggestion.field === "power" ? "powerKw" : suggestion.field;
      if (!same(projectSuggestion(suggestion, field), entry.expected[field] ?? null)) irrelevantSuggestions++;
    }
    for (const field of EVALUATED_FIELDS) {
      const expected = entry.expected[field] ?? null;
      const name = field === "powerKw" ? "power" : field;
      const extracted = analysis.fields[name];
      const value = format === undefined ? actual[field] : extracted ? reviewProjection(field, extracted.value, format) : null;
      const metric = metrics[field];
      if (expected !== null) metric.annotated++;
      if (value !== null) {
        if (same(value, expected)) metric.correct++;
        else {
          metric.wrong++;
          errors.push({ id: entry.id, field, expected, actual: value });
        }
      }
      if (expected !== null && !same(value, expected) && analysis.suggestions.some((suggestion) => {
        if (suggestion.field !== name) return false;
        return same(projectSuggestion(suggestion, field), expected);
      })) metric.suggestionCorrect++;
    }
    const checkIds = new Set(analysis.checks.map((check) => check.id));
    for (const id of entry.expectedChecks ?? []) {
      if (!checkIds.has(id)) missingChecks.push({ id: entry.id, check: id, actual: [...checkIds] });
    }
    for (const field of [...Object.values(analysis.fields), ...analysis.suggestions]) {
      for (const span of field.evidence) {
        if (span.source !== "listing" || analysis.normalizedText.slice(span.start, span.end) !== span.excerpt || span.excerpt.trim() === "") {
          evidenceViolations.push({ id: entry.id, field: field.field });
        }
        const heading = span.heading;
        if (heading && (heading.end > span.start || analysis.normalizedText.slice(heading.start, heading.end) !== heading.excerpt
          || !heading.excerpt.trimEnd().endsWith(":"))) {
          evidenceViolations.push({ id: entry.id, field: field.field, evidence: "heading" });
        }
        const window = span.sentence;
        if (!window || analysis.normalizedText.slice(window.start, window.end) !== window.excerpt
          || window.start > window.valueStart || window.valueEnd > window.end
          || window.valueStart >= window.valueEnd || window.valueEnd !== span.end) {
          evidenceViolations.push({ id: entry.id, field: field.field, evidence: "sentence" });
        }
      }
    }
  }

  // Latency: every corpus listing, several passes, after one warm-up pass.
  for (const entry of entries) analyzeListing(entry.text, options);
  const durations = [];
  for (let pass = 0; pass < repetitions; pass++) {
    for (const entry of entries) {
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
      coverageWithSuggestions: metric.annotated === 0 ? null : (metric.correct + metric.suggestionCorrect) / metric.annotated,
    };
  });
  return {
    listings: entries.length,
    ids: entries.map((entry) => entry.id),
    suggested,
    irrelevantSuggestions,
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

export function passesPrecision(report) {
  return report.fields.every((item) => (!report.ordinary || item.precision === null || item.precision >= PRECISION_THRESHOLD)
    && (item.field !== "price" || item.wrong === 0));
}

function renderSample(name, report) {
  const { fields, latency } = report;
  return [
    `## ${name} (${report.listings} annonces)`,
    "",
    `Suggestions : ${(report.suggested / report.listings).toFixed(2)} par annonce, ${report.irrelevantSuggestions} hors annotation sur ${report.suggested}.`,
    "",
    "| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...fields.map((item) => `| ${item.field} | ${item.annotated} | ${item.correct} | ${item.wrong} | ${item.suggestionCorrect} | ${format(item.precision)} | ${format(item.coverage)} | ${format(item.coverageWithSuggestions)} |`),
    "",
    `Latence p95 ${latency.p95.toFixed(2)} ms sur ${latency.samples} analyses. Extraits incohérents : ${report.evidenceViolations.length}.`,
    "",
    ...(report.errors.length === 0
      ? ["Aucune déclaration fausse."]
      : report.errors.map((error) => `- ${error.id} · ${error.field} : attendu ${JSON.stringify(error.expected)}, obtenu ${JSON.stringify(error.actual)}`)),
    "",
    ...(report.missingChecks.length === 0 ? [] : [
      "Contrôles historiques absents avec le nouveau seuil de rattachement",
      "",
      ...report.missingChecks.map((item) => `- ${item.id} · ${item.check}`),
      "",
    ]),
  ];
}

export function renderReport(report, reviews, environment) {
  return [
    "# Rapport d’évaluation — @auto-world/listing-parser",
    "",
    `Généré par \x60pnpm --filter @auto-world/listing-parser eval\x60 (Node ${process.version}, ${environment}). Référence d’âge : décembre 2026.`,
    "",
    "Le corpus du dépôt et les cinq jeux de revue sont fictifs. GPT-6.2 Astra a rédigé et annoté les jeux de revue le 2 décembre 2026 pour la PR 366. C conserve `/tmp/astra366.4zIryi/gold.tsv`. D conserve `/tmp/revue366-z0rmNr/gold.txt`. E conserve `/tmp/revue366-5-sRC3qo/gold.txt`. Ces jeux servent de garde-fous de régression.",
    "",
    "D et E reprennent le classement d’Astra. Pour le corpus du dépôt, les annonces sans étiquette de piège sont classées comme réalistes. Le corpus complet reste mesuré. A, B et C ont été ventilés à partir du texte selon la présence de pièges ciblés. Les lignes ordinaires retenues sont listées ci-dessous. Le reste de chaque jeu constitue les pièges.",
    "",
    ...reviews.filter((sample) => sample.ordinary).map((sample) => `- ${sample.name} : ${sample.ids.join(", ")}`),
    "",
    "Précision déclarée = déclarations exactes / déclarations produites. « — » signifie qu’aucune valeur n’a été déclarée pour ce champ. Couverture déclarée = déclarations exactes / valeurs annotées. La couverture avec suggestions ajoute une valeur par annonce et par champ si au moins une suggestion correspond à l’annotation et si le champ n’était pas déjà couvert. Elle ne mesure pas la précision des suggestions.",
    "",
    `Corpus du dépôt et annonces ordinaires : précision déclarée ≥ ${PRECISION_THRESHOLD} par champ déclaré. Tous les jeux, pièges compris : zéro prix déclaré faux. Budget p95 : ${LATENCY_P95_BUDGET_MS} ms.`,
    "",
    ...renderSample("Corpus du dépôt", report),
    ...reviews.flatMap((review) => renderSample(`${review.name} — ${review.ordinary ? "réalistes" : "pièges"}`, review)),
  ].join("\n");
}
