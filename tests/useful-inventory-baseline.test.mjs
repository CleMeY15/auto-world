import test from "node:test";
import assert from "node:assert/strict";
import { fixtureInventory, measureInventory, referenceTime } from "../scripts/useful-inventory-baseline.mjs";

function measure(records) {
  const report = measureInventory({ scope: "synthetic", asOf: referenceTime, records });
  const counts = report.counts;
  assert.equal(counts.inputRecords, counts.excludedRecords + counts.admittedSourceOffers + counts.additionalRowsForOffer);
  assert.equal(counts.admittedSourceOffers, counts.qualifiedSourceOffers + counts.conflictingOffers);
  return report;
}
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
  assert.equal(report.intents.find(x => x.intent.id === "france-budget-year-mileage").candidateOffers, 0);
  assert.deepEqual(report.intents.find(x => x.intent.id === "france-budget-year-mileage").rejected, { sale_country_unknown: 3 });
  assert.equal(report.eightOfTenDistinctVehicleTarget, "not_evaluated");
});
test("declared admission, expiry, retention and withdrawals exclude at the exact boundary", () => {
  for (const [changes, reason] of [
    [{ admitted: false }, "not_admitted"], [{ legalStatus: "unknown" }, "not_admitted"],
    [{ legalStatus: "restricted" }, "not_admitted"], [{ revoked: true }, "revoked_or_unknown"],
    [{ withdrawn: true }, "withdrawn_or_unknown"], [{ validUntil: referenceTime }, "expired"],
    [{ retainUntil: referenceTime }, "retention_expired"], [{ validFrom: "2026-12-01T00:00:00Z" }, "not_yet_valid"],
  ]) {
    const records = fixtureInventory(); Object.assign(records[0], { lot: "separate-test-lot", ...changes });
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
  assert.equal(report.counts.exactRepeatRows, 1);
  records[3].row = Object.fromEntries(Object.entries(records[3].row).reverse());
  assert.equal(measure(records).counts.exactRepeatRows, 1);
  records[3].row.price_amount_minor++;
  report = measure(records);
  assert.equal(report.counts.conflictingOffers, 1);
  assert.equal(report.counts.qualifiedSourceOffers, 2);
  assert.equal(report.counts.admittedSourceOffers, 3);
  assert.equal(report.counts.additionalRowsForOffer, 1);
  assert.equal(report.counts.exactRepeatRows, 0);
});
test("contradictory lot and withdrawal declarations fail closed instead of keeping an older row", () => {
  const records = fixtureInventory(); records[0].revoked = true;
  assert.equal(measure(records).counts.qualifiedSourceOffers, 0);
  assert.equal(measure(records).counts.excluded.conflicting_lot_decision, 3);
  const withdrawal = fixtureInventory();
  withdrawal.push({ ...withdrawal[0], withdrawn: true });
  assert.equal(measure(withdrawal).counts.qualifiedSourceOffers, 2);
  assert.equal(measure(withdrawal).counts.excluded.conflicting_withdrawal, 2);
  const revoked = fixtureInventory().map(record => ({ ...record, revoked: true }));
  assert.equal(measure(revoked).counts.qualifiedSourceOffers, 0);
  assert.equal(measure(revoked).counts.excluded.revoked_or_unknown, 3);
});
test("invalid photo collections and references cannot become missing or admitted", () => {
  for (const images of [{}, ["https://img.leboncoin.fr/api/v1/lbcpb1/images/../fake"], ["https://example.com/image.jpg"]]) {
    const records = fixtureInventory(); records[0].row.images = images;
    assert.equal(measure(records).fields.photo.invalid, 1);
  }
});
test("a same-brand different model never satisfies an explicit Clio intention", () => {
  const records = fixtureInventory();
  Object.assign(records[0].row, { brand: "Renault", model: "Trafic", sale_country: "FR" });
  assert.equal(measure(records).intents.find(x => x.intent.id === "clio-with-price").candidateOffers, 0);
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
test("withdrawal conflicts apply across admitted lots in either order", () => {
  const records = fixtureInventory();
  records.push({ ...records[0], lot: "synthetic-browser-v2", withdrawn: true });
  for (const input of [records, [...records].reverse()]) {
    const { counts } = measure(input);
    assert.deepEqual(counts.excluded, { conflicting_withdrawal: 2 });
    assert.equal(counts.qualifiedSourceOffers, 2);
  }
});
test("withdrawals from expired or revoked lots do not disqualify an admitted offer", () => {
  for (const [decision, reason] of [[{ validUntil: referenceTime }, "expired"], [{ revoked: true }, "revoked_or_unknown"]]) {
    const records = fixtureInventory();
    records.push({ ...records[0], lot: "old", withdrawn: true, ...decision });
    const { counts } = measure(records);
    assert.deepEqual(counts.excluded, { [reason]: 1 });
    assert.equal(counts.qualifiedSourceOffers, 3);
  }
});
test("three rows of one offer can contain both a repeat and a conflict", () => {
  const [first] = fixtureInventory();
  const { counts } = measure([first, globalThis.structuredClone(first), { ...first, row: { ...first.row, year: first.row.year + 1 } }]);
  assert.equal(counts.additionalRowsForOffer, 2);
  assert.equal(counts.exactRepeatRows, 1);
  assert.equal(counts.conflictingOffers, 1);
  assert.equal(counts.qualifiedSourceOffers, 0);
});
test("structurally invalid rows do not participate in lot decisions", () => {
  const records = fixtureInventory();
  const { source, lot } = records[0];
  const { counts } = measure([...records, { source, lot }, { source, lot, row: {} }, "malformed"]);
  assert.deepEqual(counts.excluded, { invalid_record: 2, invalid_identity: 1 });
  assert.equal(counts.qualifiedSourceOffers, 3);
});
test("the lot decision requires a consistent declared territory", () => {
  for (const territories of [["FR", "DE"], ["FR", undefined], [undefined, undefined]]) {
    const records = fixtureInventory().slice(0, 2);
    records.forEach((record, index) => { record.territory = territories[index]; });
    assert.deepEqual(measure(records).counts.excluded, { conflicting_lot_decision: 2 });
  }
});
test("photos require admission and a reference in every array slot", () => {
  const [record] = fixtureInventory();
  assert.equal(measure([record]).fields.photo.valid, 1);
  record.row.photoReferencesAdmitted = false;
  assert.equal(measure([record]).fields.photo.invalid, 1);
  record.row.photoReferencesAdmitted = true;
  record.row.images = Array(1);
  assert.equal(measure([record]).fields.photo.invalid, 1);
});
test("the latest model year is the reference year plus one and invalid brands are unknown", () => {
  const [record] = fixtureInventory();
  record.row.year = 2027;
  assert.equal(measure([record]).fields.year.valid, 1);
  record.row.year++;
  for (const brand of ["  ", 42]) {
    record.row.brand = brand;
    const report = measure([record]);
    assert.equal(report.fields.year.invalid, 1);
    assert.equal(report.intents.find(x => x.intent.id === "any-market-budget").rejected.year_not_satisfied, 1);
    assert.equal(report.segments[0].segment, "unknown");
  }
});
