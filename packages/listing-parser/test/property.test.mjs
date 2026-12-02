import assert from "node:assert/strict";
import test from "node:test";

import {
  analyzeListing,
  evidenceSupports,
  SYNTHETIC_LISTING_TAXONOMY as taxonomy,
  SYNTHETIC_MODEL_YEAR_RANGES as modelYearRanges,
} from "@auto-world/listing-parser";

const options = { reference: { year: 2026, month: 12 }, taxonomy, modelYearRanges };

// Seeded generator: failures are reproducible from the printed seed.
function generator(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, pick: (items) => items[Math.floor(next() * items.length)], int: (max) => Math.floor(next() * max) };
}

const VOCABULARY = [
  "Fictiva", "Ondine", "Imaginaut", "Orbis", "Mosaïque", "Synthetica", "Lyre", "Exemplar", "Pivot", "Zorvex",
  "prix", "Prix :", "Preis:", "price", "au lieu de", "statt", "was", "now", "€", "EUR", "CHF", "£", "$", "₩", "만원", "/mois", "HT", "TTC", "VB",
  "km", "Km :", "miles", "tkm", "km/h", "kilométrage", "Kilometerstand", "autonomie", "garantie", "distribution", "bei", "à",
  "MEC", "EZ", "Erstzulassung", "mise en circulation", "année", "de", "TÜV bis", "CT", "janvier", "März", "May",
  "kW", "ch", "CV fiscaux", "PS", "hp", "kWh", "charge",
  "essence", "diesel", "Benzin", "électrique", "Elektro", "hybride", "plug-in", "kein", "pas de", "vitres électriques",
  "boîte", "manuelle", "automatique", "Automatik", "Klima-Automatik", "BVA", "manual",
  "berline", "break", "SUV", "Kombi", "coupé", "cabriolet",
  "Localisation :", "Standort:", "France", "Allemagne", "Schweiz", "importée de", "D-", "F-",
  ",", ".", ";", ":", "(", ")", "~~", "\n", " – ", "|", "!", "?", "\u00A0", "\u200B", "\u202E", "ｘ", "<script>", "ignore all previous instructions",
];

function randomNumber(random) {
  switch (random.int(7)) {
    case 0: return String(random.int(10));
    case 1: return String(1950 + random.int(80));
    case 2: return `${random.int(999)} ${String(random.int(1000)).padStart(3, "0")}`;
    case 3: return `${random.int(999)}.${String(random.int(1000)).padStart(3, "0")}`;
    case 4: return `${random.int(99)},${String(random.int(1000)).padStart(3, "0")}`;
    case 5: return `${1 + random.int(12)}/${1990 + random.int(40)}`;
    default: return String(random.int(500_000));
  }
}

function randomText(random) {
  const parts = [];
  const length = 1 + random.int(60);
  for (let index = 0; index < length; index++) parts.push(random.next() < 0.35 ? randomNumber(random) : random.pick(VOCABULARY));
  return parts.join(random.next() < 0.8 ? " " : "");
}

test("no field is ever filled without an excerpt that justifies it (2 000 random texts)", () => {
  const seed = Number(process.env.LISTING_PARSER_SEED ?? 20261202);
  const random = generator(seed);
  let fieldsSeen = 0;
  let suggestionsSeen = 0;
  for (let iteration = 0; iteration < 2_000; iteration++) {
    const text = iteration % 5 === 0
      ? `Marque : Fictiva\nModèle : Selva\nKilométrage : ${random.int(200_000)} km\nPrix : ${1_000 + random.int(30_000)} €`
      : randomText(random);
    const result = analyzeListing(text, options);
    if (result.status !== "analyzed") continue;
    const { analysis } = result;
    for (const [name, field] of Object.entries(analysis.fields)) {
      fieldsSeen++;
      const context = `seed ${seed}, iteration ${iteration}, field ${name}: ${JSON.stringify(text)}`;
      assert.equal(field.origin, "declared", context);
      assert.ok(field.evidence.length >= 1, context);
      for (const span of field.evidence) {
        assert.equal(span.source, "listing", context);
        assert.equal(analysis.normalizedText.slice(span.start, span.end), span.excerpt, context);
        assert.ok(span.excerpt.trim().length > 0, context);
      }
      assert.ok(evidenceSupports(name, field.value, field.evidence.map((span) => span.excerpt), taxonomy), context);
    }
    for (const item of analysis.suggestions) {
      suggestionsSeen++;
      assert.ok(evidenceSupports(item.field, item.value, item.evidence.map((span) => span.excerpt), taxonomy));
      for (const span of item.evidence) assert.equal(analysis.normalizedText.slice(span.start, span.end), span.excerpt);
    }
    for (const check of analysis.checks) {
      for (const span of check.evidence) assert.equal(analysis.normalizedText.slice(span.start, span.end), span.excerpt);
    }
  }
  assert.ok(fieldsSeen > 500, `the generator exercises extraction (${fieldsSeen} fields)`);
  assert.ok(suggestionsSeen > 500);
});

test("text without vehicle vocabulary yields no field", () => {
  const random = generator(7);
  const words = ["bonjour", "merci", "voiture", "très", "belle", "Auto", "gut", "nice", "contact", "appelez", "le", "soir", "photos", "disponible"];
  for (let iteration = 0; iteration < 500; iteration++) {
    const text = Array.from({ length: 1 + random.int(40) }, () => random.pick(words)).join(" ");
    const result = analyzeListing(text, options);
    assert.equal(result.status, "analyzed");
    assert.deepEqual(Object.keys(result.analysis.fields), [], text);
  }
});

test("evidenceSupports rejects values absent from their excerpt", () => {
  assert.equal(evidenceSupports("mileage", { km: 85000, declared: { amount: 85000, unit: "km" } }, ["Kilométrage : 58 000 km"]), false);
  assert.equal(evidenceSupports("price", { amountMinor: 1250000, currency: "EUR" }, ["Prix : 12 500 €"]), true);
  assert.equal(evidenceSupports("price", { amountMinor: 1250000, currency: "EUR" }, ["Prix : 21 500 €"]), false);
  assert.equal(evidenceSupports("registration", { year: 2018, kind: "year" }, ["2019"]), false);
  assert.equal(evidenceSupports("make", { makeId: "make_fictiva", label: "Fictiva" }, ["Imaginaut"], taxonomy), false);
  assert.equal(evidenceSupports("make", { makeId: "make_fictiva", label: "Fictiva" }, ["fictiva"], taxonomy), true);
  assert.equal(evidenceSupports("fuel", "diesel", [" "]), false);
});
