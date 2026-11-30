import test from "node:test";
import assert from "node:assert/strict";
import { fixtureInventory, measureInventory, referenceTime } from "../scripts/useful-inventory-baseline.mjs";

const measure = records => measureInventory({ scope: "synthetic", asOf: referenceTime, records });
test("baseline counts source offers and missing geography without claiming vehicle coverage", () => {
  const report = measure(fixtureInventory());
  assert.equal(report.counts.inputRecords, 3);
  assert.equal(report.counts.qualifiedSourceOffers, 3);
  assert.equal(report.counts.uniqueVehicles, "unmeasured");
  for (const field of ["price", "currency", "mileage", "photo"]) {
    assert.deepEqual(report.fields[field], { denominator: 3, populated: 2, valid: 2, missing: 1, invalid: 0 });
  }
  assert.equal(report.fields.year.valid, 3);
  for (const field of ["saleCountry", "customsOrigin", "transportCost", "taxCost", "complianceCost", "registrationCost"]) assert.equal(report.fields[field].missing, 3);
  assert.equal(report.selectedRecordAge.source_capture.within30Days, 2);
  assert.equal(report.selectedRecordAge.file_export.within30Days, 1);
  assert.equal(report.segments.reduce((sum, segment) => sum + segment.offers, 0), 3);
  assert.ok(report.segments.every(segment => segment.saleCountry === "unknown"));
  assert.equal(report.intents.length, 10);
  assert.equal(report.intents.find(x => x.intent.id === "any-market-budget").candidateOffers, 2);
  assert.equal(report.intents.find(x => x.intent.id === "france-compact").candidateOffers, 0);
  assert.deepEqual(report.intents.find(x => x.intent.id === "france-compact").rejected, { sale_country_unknown: 3 });
  assert.equal(report.eightOfTenDistinctVehicleTarget, "not_evaluated");
});
test("declared admission, expiry, retention and withdrawals exclude at the exact boundary", () => {
  for (const [changes, reason] of [
    [{ admitted: false }, "not_admitted"], [{ legalStatus: "unknown" }, "not_admitted"],
    [{ legalStatus: "restricted" }, "not_admitted"], [{ revoked: true }, "revoked_or_unknown"],
    [{ withdrawn: true }, "withdrawn_or_unknown"], [{ validUntil: referenceTime }, "expired"],
    [{ retainUntil: referenceTime }, "retention_expired"], [{ validFrom: "2026-12-01T00:00:00Z" }, "not_yet_valid"],
  ]) {
    const records = fixtureInventory(); Object.assign(records[0], changes);
    const report = measure(records);
    assert.equal(report.counts.qualifiedSourceOffers, 2);
    assert.equal(report.counts.excluded[reason], 1);
    assert.equal(report.fields.price.denominator, 2);
  }
});
test("exact repeats do not multiply offers; conflicts remain separate and unresolved", () => {
  const records = fixtureInventory(); records.push(globalThis.structuredClone(records[0]));
  let report = measure(records);
  assert.equal(report.counts.qualifiedSourceOffers, 3);
  assert.equal(report.counts.duplicateRows, 1);
  records[3].row.price_amount_minor++;
  report = measure(records);
  assert.equal(report.counts.conflictingOffers, 1);
  assert.equal(report.counts.qualifiedSourceOffers, 2);
  assert.equal(report.counts.admittedSourceOffers, 3);
});
test("zero is observed, invalid values remain invalid and currencies are never converted", () => {
  const records = fixtureInventory();
  Object.assign(records[0].row, { price_amount_minor: 0, mileage_km: 0, sale_country: "DE", customs_origin: "KR" });
  Object.assign(records[1].row, { price_amount_minor: -1, price_currency: "EUR", mileage_km: "0" });
  records[2].row.price_currency = "USD";
  const report = measure(records);
  assert.equal(report.fields.price.valid, 2);
  assert.equal(report.fields.price.invalid, 1);
  assert.equal(report.fields.mileage.invalid, 1);
  assert.equal(report.intents.find(x => x.intent.id === "zero-price-boundary").candidateOffers, 1);
  assert.equal(report.intents.find(x => x.intent.id === "usd-original-price").candidateOffers, 1);
  assert.equal(report.intents.find(x => x.intent.id === "germany-import").candidateOffers, 1);
  assert.equal(report.intents.find(x => x.intent.id === "korea-import").candidateOffers, 0);
});
test("missing, invalid, future dates and unknown date kinds never become fresh observations", () => {
  for (const [value, counter] of [[null, "missing"], ["2026-02-31T12:00:00Z", "invalid"], ["2026-12-01T12:00:00Z", "future"]]) {
    const records = fixtureInventory(); records[0].row.observed_at = value;
    const report = measure(records);
    assert.equal(report.selectedRecordAge[counter], 1);
    assert.equal(report.intents[0].rejected.record_date_not_usable, 1);
  }
  const records = fixtureInventory(); records[0].row.observed_at_kind = "index_time";
  assert.equal(measure(records).selectedRecordAge.unknownKind, 1);
});
test("fixture mutations are isolated and real-stock mode cannot be accidentally requested", () => {
  const records = fixtureInventory(); records[0].row.images.length = 0;
  assert.equal(fixtureInventory()[0].row.images.length, 1);
  assert.throws(() => measureInventory({ scope: "production", asOf: referenceTime, records }), /scope/);
  assert.throws(() => measureInventory({ scope: "synthetic", asOf: "tomorrow", records }), /scope/);
  assert.equal(measure([null]).counts.excluded.invalid_record, 1);
  records[0].row.source_listing_id = 100;
  assert.equal(measure(records).counts.excluded.invalid_identity, 1);
});
