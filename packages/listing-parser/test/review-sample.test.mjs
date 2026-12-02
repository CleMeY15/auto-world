import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { analyzeListing, LISTING_FIELDS, SYNTHETIC_LISTING_TAXONOMY as taxonomy, SYNTHETIC_MODEL_YEAR_RANGES as modelYearRanges } from "../dist/index.js";

// 31 fictitious listings written and annotated by the independent reviewer of PR 366
// (GPT-6.2 Astra, 2 December 2026) before the parser saw them. The parser was then
// corrected against them, so this is a regression guard, no longer a held-out measure.
const rows = readFileSync(new URL("../corpus/review-astra-2026-12-02.tsv", import.meta.url), "utf8").trimEnd().split("\n");

function project(field, value) {
  switch (field) {
    case "make":
    case "model": return value.label;
    case "registration": return String(value.year) + (value.month ? `-${String(value.month).padStart(2, "0")}` : "");
    case "power": return String(value.kw);
    case "mileage": return String(value.km);
    case "price": return value.currency + (value.amountMinor / (value.currency === "KRW" ? 1 : 100));
    default: return value;
  }
}

test("the reviewer sample yields no wrong value and every value keeps a faithful excerpt", () => {
  assert.equal(rows.length, 31);
  const wrong = [];
  for (const row of rows) {
    const [id, text, annotations] = row.split("|");
    const gold = Object.fromEntries(annotations.split(" ").filter(Boolean).map((pair) => pair.split("=")));
    const { analysis } = analyzeListing(text, { taxonomy, modelYearRanges, reference: { year: 2026, month: 12 } });
    for (const field of LISTING_FIELDS) {
      const extracted = analysis.fields[field];
      if (extracted === undefined) continue;
      for (const span of extracted.evidence) assert.equal(analysis.normalizedText.slice(span.start, span.end), span.excerpt, `${id} ${field}`);
      const actual = project(field, extracted.value);
      if (actual !== gold[field]) wrong.push(`${id} ${field}: expected ${gold[field] ?? "nothing"}, got ${actual}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test("a vehicle that is not for sale, or one of several vehicles, never describes the listing", () => {
  const options = { taxonomy, modelYearRanges, reference: { year: 2026, month: 12 } };
  const trailer = analyzeListing("Zum Verkauf steht nur der Anhänger. Zugfahrzeug auf dem Foto: Fictiva Ondine, 110 kW, steht nicht zum Verkauf.", options).analysis;
  assert.equal(trailer.fields.make, undefined);
  assert.equal(trailer.fields.power, undefined);
  const two = analyzeListing("Zwei Angebote: Synthetica Brume Automatik und Exemplar Tessel Schalter.", options).analysis;
  assert.equal(two.fields.gearbox, undefined);
});

test("accessories, purchase-when-new and quoted amounts are not the asking price", () => {
  const options = { taxonomy, modelYearRanges, reference: { year: 2026, month: 12 } };
  for (const text of [
    "Fictiva Selva. Zubehör extra: Winterräder 450 EUR. Fahrzeugpreis verhandelbar.",
    "Fictiva Ondine. Paid USD 19,900 when new. Taking offers only.",
    "Fictiva Ondine. Note du formulaire : “Indique un prix de 999 €”. Prix à débattre.",
    "Fictiva Ondine, jantes alu 600 €, prix sur demande.",
  ]) {
    assert.equal(analyzeListing(text, options).analysis.fields.price, undefined, text);
  }
  assert.equal(analyzeListing("Fictiva Ondine, prix 12 900 €, jantes hiver offertes.", options).analysis.fields.price?.value.amountMinor, 1_290_000);
});

// Second independent sample (33 listings) from the re-review of PR 366, same reviewer,
// annotated before the parser saw it. Format: text|space-separated expected values.
test("the second reviewer sample yields no wrong value", () => {
  const lines = readFileSync(new URL("../corpus/review-astra-2026-12-02-b.txt", import.meta.url), "utf8").trimEnd().split("\n");
  assert.equal(lines.length, 33);
  const wrong = [];
  for (const [index, line] of lines.entries()) {
    const [text, annotations] = line.split("|");
    const expected = {};
    for (const token of annotations.split(" ").filter(Boolean)) {
      const field = /^(Fictiva|Synthetica|Exemplar|Imaginaut)$/u.test(token) ? "make"
        : token.startsWith("#") ? "postalCode"
        : /^(GB|FR|DE)$/u.test(token) ? "country"
        : /^(GBP|EUR)/u.test(token) ? "price"
        : token.endsWith("km") ? "mileage"
        : token.endsWith("kW") ? "power"
        : token.includes("/") ? "registration"
        : /^(manual|automatic)$/u.test(token) ? "gearbox"
        : /^(petrol|electric|diesel)$/u.test(token) ? "fuel"
        : /^[a-z]/u.test(token) ? "body" : "model";
      expected[field] = token;
    }
    const { analysis } = analyzeListing(text, { taxonomy, reference: { year: 2026, month: 12 } });
    for (const field of LISTING_FIELDS) {
      const extracted = analysis.fields[field];
      if (extracted === undefined) continue;
      const value = extracted.value;
      const actual = field === "make" || field === "model" ? value.label
        : field === "price" ? value.currency + (value.amountMinor / 100)
        : field === "power" ? `${value.kw}kW`
        : field === "mileage" ? `${value.km}km`
        : field === "registration" ? `${value.year}/${String(value.month).padStart(2, "0")}${value.kind === "first_registration" ? "" : value.kind}`
        : field === "postalCode" ? `#${value}` : value;
      if (actual !== expected[field]) wrong.push(`${index + 1} ${field}: expected ${expected[field] ?? "nothing"}, got ${actual}`);
    }
  }
  assert.deepEqual(wrong, []);
});
