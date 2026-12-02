import assert from "node:assert/strict";
import test from "node:test";

import {
  analyzeListing,
  parseCorrection,
  parseLocaleNumberHundredths,
  SYNTHETIC_LISTING_TAXONOMY as taxonomy,
  SYNTHETIC_MODEL_YEAR_RANGES as modelYearRanges,
  toCorrections,
  workspaceBoundary,
} from "@auto-world/listing-parser";

const reference = { year: 2026, month: 12 };
const options = { reference, taxonomy, modelYearRanges };
const analyze = (text, extra = {}) => {
  const result = analyzeListing(text, { ...options, ...extra });
  assert.equal(result.status, "analyzed");
  return result.analysis;
};
const ids = (items) => items.map((item) => item.id);

test("exposes the built package root", () => {
  assert.deepEqual(workspaceBoundary, { name: "@auto-world/listing-parser", kind: "package", status: "active" });
});

test("parses FR, DE, EN and CH number formats exactly", () => {
  assert.equal(parseLocaleNumberHundredths("12 500"), 1_250_000);
  assert.equal(parseLocaleNumberHundredths("12.500"), 1_250_000);
  assert.equal(parseLocaleNumberHundredths("12,500"), 1_250_000);
  assert.equal(parseLocaleNumberHundredths("12'500"), 1_250_000);
  assert.equal(parseLocaleNumberHundredths("12.500,50"), 1_250_050);
  assert.equal(parseLocaleNumberHundredths("12,500.5"), 1_250_050);
  assert.equal(parseLocaleNumberHundredths("12 500,5"), 1_250_050);
  assert.equal(parseLocaleNumberHundredths("12.500.50"), undefined);
  assert.equal(parseLocaleNumberHundredths("12.500,000"), undefined);
});

test("lists undeclared decision fields as not specified", () => {
  const analysis = analyze("Fictiva Ondine essence, 85 000 km.");
  assert.deepEqual(analysis.missing.map((item) => item.field), ["registration", "price", "gearbox", "power", "body", "country", "postalCode"]);
  assert.ok(ids(analysis.requests).includes("ask_price"));
  assert.ok(ids(analysis.checks).includes("price_absent"));
});

test("contradictions leave the field unknown and ask for confirmation", () => {
  const analysis = analyze("Fictiva Ondine. Kilométrage : 85 000 km. Le compteur affiche 58 000 km.");
  assert.equal(analysis.fields.mileage, undefined);
  assert.deepEqual(analysis.missing.find((item) => item.field === "mileage"), { field: "mileage", reason: "conflicting" });
  const check = analysis.checks.find((item) => item.id === "conflicting_values");
  assert.deepEqual(check.evidence.map((span) => span.excerpt), ["Kilométrage : 85 000 km", "affiche 58 000 km"]);
  assert.ok(analysis.requests.some((request) => request.id === "confirm_value" && request.field === "mileage"));
});

test("annual mileage, future year and model years are checked deterministically", () => {
  assert.ok(ids(analyze("Exemplar Tessel, MEC 01/2024, 148 000 km").checks).includes("mileage_per_year_high"));
  assert.ok(ids(analyze("Synthetica Lyre de 2008, 19 000 km").checks).includes("mileage_per_year_low"));
  const normal = analyze("Exemplar Tessel, MEC 01/2020, 90 000 km");
  assert.ok(!ids(normal.checks).some((id) => id.startsWith("mileage_per_year")));
  assert.ok(ids(analyze("Fictiva Selva, mise en circulation : 05/2027").checks).includes("registration_in_future"));
  const outside = analyze("Imaginaut Quill, mise en circulation 2015");
  assert.deepEqual(outside.checks.find((check) => check.id === "registration_outside_model_range").params, { year: 2015, from: 2020, to: 2026 });
  assert.ok(!ids(analyze("Imaginaut Quill, mise en circulation 2015", { modelYearRanges: undefined }).checks).includes("registration_outside_model_range"));
});

test("kW and ch must describe the same engine", () => {
  const analysis = analyze("Moteur 96 kW (150 ch)");
  assert.equal(analysis.fields.power, undefined);
  assert.deepEqual(analysis.checks.find((check) => check.id === "power_units_mismatch").params, { kw: 96, declared: 150, expected: 131, hp: 0 });
  assert.equal(analyze("Moteur 110 kW (150 ch)").fields.power.value.kw, 110);
});

test("requests follow the declared vehicle", () => {
  const young = analyze("Exemplar Tessel électrique, mise en circulation : 06/2024, 30 000 km, prix 25 000 €");
  assert.ok(!ids(young.requests).includes("inspection_report"), "no inspection under four years");
  assert.ok(ids(young.requests).includes("battery_health_report"));
  const old = analyze("Fictiva Ondine diesel de 2012, 168 000 km, 4 000 €. Importée d'Allemagne.");
  for (const id of ["inspection_report", "timing_belt_proof", "import_documents", "administrative_status", "spare_key", "maintenance_invoices"]) {
    assert.ok(ids(old.requests).includes(id), id);
  }
  assert.deepEqual([...new Set(old.requests.map((request) => request.kind))], ["question", "document"]);
});

test("buyer corrections replace a value, keep the original excerpt and settle conflicts", () => {
  const text = "Fictiva Ondine. Kilométrage : 85 000 km. Le compteur affiche 58 000 km. Prix : 9 000 €";
  const corrections = toCorrections({ mileage: { text: "85 000" }, price: { text: "8 500", option: "EUR" } }, { taxonomy, reference });
  const analysis = analyze(text, { corrections });
  assert.equal(analysis.fields.mileage.origin, "corrected");
  assert.equal(analysis.fields.mileage.value.km, 85_000);
  assert.deepEqual(analysis.fields.mileage.evidence, [{ source: "user", excerpt: "85 000" }]);
  assert.equal(analysis.fields.price.value.amountMinor, 850_000);
  assert.deepEqual(analysis.fields.price.replaced.map((span) => span.excerpt), ["Prix : 9 000 €"]);
  assert.ok(!analysis.checks.some((check) => check.fields.includes("mileage") && check.id === "conflicting_values"));
});

test("stored corrections are parsed again and invalid ones are dropped", () => {
  const corrections = toCorrections({
    mileage: { text: "beaucoup" },
    price: { text: "12 000", option: "XYZ" },
    fuel: { text: "", option: "nuclear" },
    gearbox: { text: "", option: "manual" },
    make: { text: "", option: "make_imaginaut" },
    model: { text: "", option: "model_fictiva_ondine" },
    registration: { text: "13/2020" },
    __proto__: { text: "x" },
  }, { taxonomy, reference });
  assert.deepEqual(Object.keys(corrections).sort(), ["gearbox", "make"]);
  assert.equal(parseCorrection("model", { text: "", option: "model_imaginaut_orbis" }, { taxonomy, reference, makeId: "make_imaginaut" }).value.label, "Orbis");
  assert.equal(parseCorrection("registration", { text: "03/2018" }, { reference }).value.month, 3);
  assert.equal(parseCorrection("power", { text: "150", option: "ch" }, { reference }).value.kw, 110);
  assert.equal(parseCorrection("mileage", { text: "52 000 miles" }, { reference }).value.km, 83_686);
});
