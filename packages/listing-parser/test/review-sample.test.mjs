import assert from "node:assert/strict";
import test from "node:test";

import { analyzeListing, SYNTHETIC_LISTING_TAXONOMY as taxonomy, SYNTHETIC_MODEL_YEAR_RANGES as modelYearRanges } from "../dist/index.js";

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
  const sameSentence = analyzeListing("Fictiva Ondine, prix 12 900 €, jantes hiver offertes.", options).analysis;
  assert.equal(sameSentence.fields.price, undefined);
  assert.equal(sameSentence.suggestions.find((item) => item.field === "price")?.value.amountMinor, 1_290_000);
  assert.equal(analyzeListing("Fictiva Ondine, prix 12 900 €. Jantes hiver offertes.", options).analysis.fields.price?.value.amountMinor, 1_290_000);
});

test("retained vehicles and ordinal or color references are tagged for confirmation in three languages", () => {
  const options = { taxonomy, reference: { year: 2026, month: 12 } };
  for (const [text, field, reason] of [
    ["Vends la remorque. La Fictiva Ondine de 88 kW reste dans la famille.", "power", "possibly_not_sold"],
    ["Nur der Anhänger wird abgegeben. Unser Fictiva Selva mit Automatik bleibt im Familienbesitz.", "gearbox", "possibly_not_sold"],
    ["Selling just the trailer. The Fictiva Selva diesel will stay in our garage.", "make", "possibly_not_sold"],
    ["Deux voitures à céder séparément. La première a 53 710 km.", "mileage", "several_vehicles"],
    ["Zwei Wagen einzeln abzugeben. Der erste hat 72 kW.", "power", "several_vehicles"],
    ["Two cars available separately. The red one has 63 kW.", "power", "several_vehicles"],
  ]) {
    const { analysis } = analyzeListing(text, options);
    assert.equal(analysis.fields[field], undefined, text);
    assert.equal(analysis.suggestions.find((item) => item.field === field)?.reason, reason, text);
    assert.equal(analysis.checks.some((check) => check.fields.includes(field)), false, text);
  }
});
