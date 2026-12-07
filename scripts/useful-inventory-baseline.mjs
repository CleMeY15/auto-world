import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { makeCatalogueRows } from "../apps/web/test/fixtures/private-catalog.mjs";

export const referenceTime = "2026-11-30T12:00:00.000Z";
const permitted = new Set(["official_api", "licensed_partner", "dealer_feed", "permitted_crawl"]);
const currencies = new Set(["EUR", "USD", "KRW"]);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const country = value => typeof value === "string" && /^[A-Z]{2}$/u.test(value);
const photoPattern = /^https:\/\/img\.leboncoin\.fr\/api\/v1\/lbcpb1\/images\/(?:(?:[0-9a-f]{2}\/){3}(?:[0-9a-f]{40}\.jpg|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})|gh\/(?:[0-9a-f]{2}\/){2}gh[0-9a-f]{38}\.jpg)(?:\?rule=[A-Za-z0-9_-]{1,100})?$/u;
function instant(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/u.test(value)) return null;
  const micros = value.match(/\.\d{3}(\d{1,3})/u)?.[1] ?? "";
  const parsed = Date.parse(value);
  const day = Date.parse(value.slice(0, 10) + "T00:00:00Z");
  return Number.isFinite(parsed) && Number.isFinite(day)
    && new Date(day).toISOString().slice(0, 10) === value.slice(0, 10) ? BigInt(parsed) * 1000n + BigInt(micros.padEnd(3, "0")) : null;
}
function validPhotos(value, row) {
  if (!Array.isArray(value) || value.length > 200 || row.photoReferencesAdmitted !== true) return false;
  for (let index = 0; index < value.length; index++) {
    if (typeof value[index] !== "string" || !photoPattern.test(value[index])) return false;
  }
  return true;
}
const fields = {
  price: { read: row => row.price_amount_minor, valid: (value, row) => integer(value) && currencies.has(row.price_currency) },
  currency: { read: row => row.price_currency, valid: value => currencies.has(value) },
  year: { read: row => row.year, valid: (value, row, maxYear) => integer(value) && value >= 1886 && value <= maxYear },
  mileage: { read: row => row.mileage_km, valid: integer },
  saleCountry: { read: row => row.sale_country, valid: country },
  customsOrigin: { read: row => row.customs_origin, valid: country },
  photo: { read: row => Array.isArray(row.images) && row.images.length === 0 ? null : row.images,
    valid: validPhotos },
  transportCost: { read: row => row.transport_minor, valid: integer },
  taxCost: { read: row => row.tax_minor, valid: integer },
  complianceCost: { read: row => row.compliance_minor, valid: integer },
  registrationCost: { read: row => row.registration_minor, valid: integer },
};
function fieldState(row, field, maxYear) {
  const value = field.read(row);
  return value == null ? "missing" : field.valid(value, row, maxYear) ? "valid" : "invalid";
}
function coverage(rows, maxYear) {
  return Object.fromEntries(Object.entries(fields).map(([name, field]) => {
    const counts = { denominator: rows.length, populated: 0, valid: 0, missing: 0, invalid: 0 };
    for (const row of rows) counts[fieldState(row, field, maxYear)]++;
    counts.populated = counts.valid + counts.invalid;
    return [name, counts];
  }));
}
export function fixtureInventory() {
  return makeCatalogueRows().map(row => ({
    source: "synthetic-browser-source", lot: "synthetic-browser-v1", territory: "FR",
    legalStatus: "permitted_crawl", admitted: true, revoked: false, withdrawn: false,
    validFrom: "2026-11-01T00:00:00Z", validUntil: "2026-12-01T00:00:00Z",
    retainUntil: "2026-12-01T00:00:00Z", row: { ...row, photoReferencesAdmitted: true },
  }));
}
// Authored synthetic needs, not observed traffic or evidence of distinct vehicles.
export const buyerIntents = [
  { id: "france-budget-year-mileage", saleCountries: ["FR"], maxPrice: 2000000, minYear: 2020, maxKm: 60000 },
  { id: "any-market-budget", saleCountries: [], maxPrice: 2000000, minYear: 2020, maxKm: 60000 },
  { id: "low-mileage", saleCountries: [], maxPrice: 2000000, maxKm: 40000 },
  { id: "lower-budget", saleCountries: [], maxPrice: 1500000 },
  { id: "clio-with-price", saleCountries: [], maxPrice: 2000000, brand: "Renault", model: "Clio" },
  { id: "germany-import", saleCountries: ["DE"], maxPrice: 2500000 },
  { id: "korea-import", saleCountries: ["KR"], maxPrice: 2500000 },
  { id: "usd-original-price", saleCountries: [], maxPrice: 2000000, currency: "USD" },
  { id: "electric", saleCountries: [], maxPrice: 3000000, fuel: "Électrique" },
  { id: "zero-price-boundary", saleCountries: [], maxPrice: 0 },
].map(intent => ({ destination: "FR", currency: "EUR", provenance: "authored-synthetic-owner-objectives", ...intent }));

function rejectReason(row, intent, at, maxYear) {
  const observed = instant(row.observed_at);
  if (observed === null || observed > at || !["source_capture", "file_export"].includes(row.observed_at_kind)) return "record_date_not_usable";
  return buyerRejection(row, intent, maxYear);
}

// Shared after each source has validated observation time and mapped its fields.
export function buyerRejection(row, intent, maxYear) {
  if (intent.saleCountries.length && !country(row.sale_country)) return "sale_country_unknown";
  if (intent.saleCountries.length && !intent.saleCountries.includes(row.sale_country)) return "sale_country_mismatch";
  if (fieldState(row, fields.price) !== "valid") return "price_missing_or_invalid";
  if (row.price_currency !== intent.currency) return "currency_mismatch_no_conversion";
  if (row.price_amount_minor > intent.maxPrice) return "over_budget";
  if (intent.minYear != null && (fieldState(row, fields.year, maxYear) !== "valid" || row.year < intent.minYear)) return "year_not_satisfied";
  if (intent.maxKm != null && (fieldState(row, fields.mileage) !== "valid" || row.mileage_km > intent.maxKm)) return "mileage_not_satisfied";
  if (intent.brand && intent.brand !== row.brand) return "brand_mismatch";
  if (intent.model && intent.model !== row.model) return "model_mismatch";
  if (intent.fuel && intent.fuel !== row.fuel) return "fuel_not_satisfied";
  return null;
}
function structureExclusion(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)
    || !record.row || typeof record.row !== "object" || Array.isArray(record.row)) return "invalid_record";
  if (typeof record.source !== "string" || !record.source || typeof record.lot !== "string" || !record.lot
    || typeof record.row.source_listing_id !== "string" || !/^[1-9][0-9]{0,19}$/u.test(record.row.source_listing_id)) return "invalid_identity";
  return null;
}
function lotExclusion(record, at) {
  if (!permitted.has(record.legalStatus) || record.admitted !== true) return "not_admitted";
  if (record.revoked !== false) return "revoked_or_unknown";
  const from = instant(record.validFrom), until = instant(record.validUntil), retention = instant(record.retainUntil);
  if (from === null || until === null || retention === null) return "invalid_validity";
  if (from > at) return "not_yet_valid";
  if (until <= at) return "expired";
  if (retention <= at) return "retention_expired";
  return null;
}
function ageSummary(rows, at) {
  const result = { missing: 0, invalid: 0, future: 0, unknownKind: 0,
    source_capture: { within1Day: 0, within7Days: 0, within30Days: 0, over30Days: 0 },
    file_export: { within1Day: 0, within7Days: 0, within30Days: 0, over30Days: 0 } };
  for (const row of rows) {
    if (row.observed_at == null) { result.missing++; continue; }
    const time = instant(row.observed_at);
    if (time === null) { result.invalid++; continue; }
    if (time > at) { result.future++; continue; }
    if (!["source_capture", "file_export"].includes(row.observed_at_kind)) { result.unknownKind++; continue; }
    const age = at - time, day = 86_400_000_000n;
    result[row.observed_at_kind][age <= day ? "within1Day" : age <= 7n * day ? "within7Days" : age <= 30n * day ? "within30Days" : "over30Days"]++;
  }
  return result;
}

/** Synthetic diagnostic only. This function never admits a production source. */
export function measureInventory({ scope, asOf, records, intents = buyerIntents }) {
  const at = instant(asOf);
  if (scope !== "synthetic" || at === null || !Array.isArray(records) || records.length > 10000) throw new Error("invalid_synthetic_diagnostic_scope");
  const maxYear = new Date(asOf).getUTCFullYear() + 1;
  const excluded = {}, lots = new Map(), offers = new Map();
  function exclude(reason, count) {
    excluded[reason] = (excluded[reason] ?? 0) + count;
  }
  // Resolve current declarations, never precedence by arrival order.
  for (const record of records) {
    const reason = structureExclusion(record);
    if (reason) { exclude(reason, 1); continue; }
    const key = JSON.stringify([record.source, record.lot]);
    const lot = lots.get(key) ?? { records: [], decisions: new Set() };
    lot.records.push(record);
    lot.decisions.add(JSON.stringify([record.legalStatus, record.admitted, record.revoked,
      record.validFrom, record.validUntil, record.territory]));
    lots.set(key, lot);
  }
  for (const lot of lots.values()) {
    if (lot.decisions.size > 1 || typeof lot.records[0].territory !== "string" || !lot.records[0].territory.trim()) {
      exclude("conflicting_lot_decision", lot.records.length);
      continue;
    }
    for (const record of lot.records) {
      const reason = lotExclusion(record, at);
      if (reason) { exclude(reason, 1); continue; }
      const key = JSON.stringify([record.source, record.row.source_listing_id]);
      const group = offers.get(key) ?? [];
      group.push(record);
      offers.set(key, group);
    }
  }
  let admittedSourceOffers = 0, additionalRowsForOffer = 0, exactRepeatRows = 0, conflictingOffers = 0;
  const qualified = [];
  for (const group of offers.values()) {
    if (group.some(record => record.withdrawn !== group[0].withdrawn)) {
      exclude("conflicting_withdrawal", group.length);
      continue;
    }
    if (group[0].withdrawn !== false) {
      exclude("withdrawn_or_unknown", group.length);
      continue;
    }
    admittedSourceOffers++;
    additionalRowsForOffer += group.length - 1;
    const variants = [];
    for (const record of group) {
      if (variants.some(row => isDeepStrictEqual(row, record.row))) exactRepeatRows++;
      else variants.push(record.row);
    }
    if (variants.length !== 1) { conflictingOffers++; continue; }
    qualified.push({ ...group[0], lots: [...new Set(group.map(record => record.lot))].sort() });
  }
  const rows = qualified.map(record => record.row);
  const segments = new Map();
  for (const record of qualified) {
    const dimensions = { source: record.source, lots: record.lots,
      saleCountry: country(record.row.sale_country) ? record.row.sale_country : "unknown",
      segment: typeof record.row.brand === "string" && record.row.brand.trim() ? record.row.brand : "unknown" };
    const key = JSON.stringify(dimensions);
    const group = segments.get(key) ?? { dimensions, rows: [] };
    group.rows.push(record.row); segments.set(key, group);
  }
  return {
    scope, asOf, limitation: "Synthetic fixtures only; not production admission, stock coverage or vehicle resolution.",
    counts: { inputRecords: records.length, excludedRecords: Object.values(excluded).reduce((a, b) => a + b, 0),
      excluded, admittedSourceOffers, additionalRowsForOffer, exactRepeatRows, conflictingOffers, qualifiedSourceOffers: rows.length,
      uniqueVehicles: "unmeasured" },
    fields: coverage(rows, maxYear), selectedRecordAge: ageSummary(rows, at),
    firstSeen: "unmeasured", indexedAt: "unmeasured", currentRealStock: "unmeasured",
    segments: [...segments.values()].map(({ dimensions, rows }) => ({ ...dimensions, offers: rows.length, fields: coverage(rows, maxYear), selectedRecordAge: ageSummary(rows, at) })),
    intents: intents.map(intent => {
      const rejected = {}; let candidateOffers = 0;
      for (const row of rows) {
        const reason = rejectReason(row, intent, at, maxYear);
        if (reason) rejected[reason] = (rejected[reason] ?? 0) + 1; else candidateOffers++;
      }
      return { intent, denominator: rows.length, candidateOffers, rejected, distinctVehicles: "unmeasured" };
    }),
    eightOfTenDistinctVehicleTarget: "not_evaluated",
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) throw new Error("fixture_diagnostic_accepts_no_external_inputs");
  console.log(JSON.stringify(measureInventory({ scope: "synthetic", asOf: referenceTime, records: fixtureInventory() }), null, 2));
}
