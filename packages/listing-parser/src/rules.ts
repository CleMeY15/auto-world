import type { ModelId } from "@auto-world/vehicle-taxonomy";

import {
  LISTING_FIELDS,
  type CountryCode,
  type ListingCheck,
  type ListingFieldName,
  type ListingFields,
  type ListingRequest,
  type ListingSuggestion,
  type MissingField,
  type MissingReason,
  type ModelYearRange,
  type ReferenceMonth,
  type RegistrationValue,
} from "./types.js";

export const MILEAGE_PER_YEAR_HIGH = 40_000;
export const MILEAGE_PER_YEAR_LOW = 3_000;
export const INSPECTION_AGE_YEARS = 4;
export const TIMING_BELT_KM = 100_000;

/** Age bounds in months; a year without month spans January to December of that year. */
export function registrationAgeMonths(registration: RegistrationValue, reference: ReferenceMonth): { readonly min: number; readonly max: number } {
  const now = reference.year * 12 + (reference.month - 1);
  if (registration.month !== undefined) {
    const age = now - (registration.year * 12 + (registration.month - 1));
    return { min: age, max: age };
  }
  return { min: now - (registration.year * 12 + 11), max: now - registration.year * 12 };
}

export function isRegistrationInFuture(registration: RegistrationValue, reference: ReferenceMonth): boolean {
  return registrationAgeMonths(registration, reference).max < 0;
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export interface DerivationInput {
  readonly fields: ListingFields;
  /** Extraction-level checks (conflicts, price ambiguity, instruction-like text). */
  readonly extractionChecks: readonly ListingCheck[];
  readonly reasons: ReadonlyMap<ListingFieldName, MissingReason>;
  readonly reference: ReferenceMonth;
  readonly modelYearRanges?: ReadonlyMap<ModelId, ModelYearRange>;
  readonly mentionsImport: boolean;
}

export function deriveChecks(input: DerivationInput): readonly ListingCheck[] {
  const { fields, reference } = input;
  const checks: ListingCheck[] = [...input.extractionChecks];
  const registration = fields.registration;
  if (registration) {
    const evidence = registration.origin === "declared" ? registration.evidence : [];
    if (isRegistrationInFuture(registration.value, reference)) {
      checks.push({ id: "registration_in_future", fields: ["registration"], evidence, params: { year: registration.value.year } });
    }
    const model = fields.model;
    const range = model ? input.modelYearRanges?.get(model.value.modelId) : undefined;
    if (model && range && (registration.value.year < range.from - 1 || registration.value.year > range.to + 1)) {
      checks.push({
        id: "registration_outside_model_range",
        fields: ["registration", "model"],
        evidence: [...evidence, ...(model.origin === "declared" ? model.evidence.slice(0, 1) : [])],
        params: { year: registration.value.year, from: range.from, to: range.to },
      });
    }
    const mileage = fields.mileage;
    if (mileage && mileage.value.km > 0) {
      const age = registrationAgeMonths(registration.value, reference);
      const mileageEvidence = mileage.origin === "declared" ? mileage.evidence.slice(0, 1) : [];
      const maxYears = Math.max(age.max, 3) / 12;
      const minYears = age.min / 12;
      if (age.max >= 0 && mileage.value.km / maxYears > MILEAGE_PER_YEAR_HIGH) {
        checks.push({
          id: "mileage_per_year_high",
          fields: ["mileage", "registration"],
          evidence: [...mileageEvidence, ...evidence.slice(0, 1)],
          params: { kmPerYear: roundTo(mileage.value.km / maxYears, 1_000), threshold: MILEAGE_PER_YEAR_HIGH },
        });
      } else if (minYears >= 3 && mileage.value.km / minYears < MILEAGE_PER_YEAR_LOW) {
        checks.push({
          id: "mileage_per_year_low",
          fields: ["mileage", "registration"],
          evidence: [...mileageEvidence, ...evidence.slice(0, 1)],
          params: { kmPerYear: roundTo(mileage.value.km / minYears, 100), threshold: MILEAGE_PER_YEAR_LOW },
        });
      }
    }
  }
  return checks;
}

export function deriveMissing(fields: ListingFields, reasons: ReadonlyMap<ListingFieldName, MissingReason>): readonly MissingField[] {
  return LISTING_FIELDS.filter((field) => fields[field] === undefined).map((field) => ({
    field,
    reason: reasons.get(field) ?? (field === "model" ? reasons.get("make") : undefined) ?? "absent",
  }));
}

const ASK_FOR: readonly (readonly [ListingFieldName, ListingRequest["id"]])[] = [
  ["registration", "ask_registration"],
  ["mileage", "ask_mileage"],
  ["price", "ask_price"],
  ["fuel", "ask_fuel"],
  ["gearbox", "ask_gearbox"],
  ["power", "ask_power"],
];

export function deriveRequests(input: DerivationInput, checks: readonly ListingCheck[], missing: readonly MissingField[], suggestions: readonly ListingSuggestion[]): readonly ListingRequest[] {
  const { fields, reference } = input;
  const requests: ListingRequest[] = [];
  const missingFields = new Set(missing.map((item) => item.field));
  const unsettled = missing.filter((item) => item.reason === "conflicting" || item.reason === "ambiguous").map((item) => item.field);
  for (const field of unsettled) {
    if (field === "model" && unsettled.includes("make")) continue;
    if (field === "postalCode" && unsettled.includes("country")) continue;
    // Suggestions are grouped by distinct candidate value during extraction.
    const multipleValues = suggestions.filter((item) => item.field === field).length > 1
      || checks.some((check) => (check.id === "conflicting_values" || check.id === "price_ambiguous" || check.id === "price_currency_ambiguous")
        && check.fields.includes(field) && Number(check.params.count) > 1);
    requests.push({ id: "confirm_value", kind: "question", field, ...(multipleValues ? { multipleValues: true } as const : {}) });
  }
  if ((missingFields.has("make") || missingFields.has("model")) && !unsettled.includes("make") && !unsettled.includes("model")) {
    requests.push({ id: "ask_make_model", kind: "question" });
  }
  for (const [field, id] of ASK_FOR) {
    if (missingFields.has(field) && !unsettled.includes(field)) requests.push({ id, kind: "question", field });
  }
  if (missingFields.has("country") && missingFields.has("postalCode") && !unsettled.includes("country") && !unsettled.includes("postalCode")) {
    requests.push({ id: "ask_location", kind: "question" });
  }
  if (checks.some((check) => check.id === "mileage_per_year_high" || check.id === "mileage_per_year_low")) {
    requests.push({ id: "ask_mileage_history", kind: "question", field: "mileage" });
  }
  requests.push({ id: "ask_owners", kind: "question" });

  requests.push({ id: "registration_certificate", kind: "document" });
  const registration = fields.registration?.value;
  const youngerThanInspectionAge = registration !== undefined && registrationAgeMonths(registration, reference).max < INSPECTION_AGE_YEARS * 12;
  if (!youngerThanInspectionAge) requests.push({ id: "inspection_report", kind: "document" });
  requests.push({ id: "administrative_status", kind: "document" });
  requests.push({ id: "maintenance_invoices", kind: "document" });
  const fuel = fields.fuel?.value;
  if ((fields.mileage?.value.km ?? 0) >= TIMING_BELT_KM && fuel !== "electric") requests.push({ id: "timing_belt_proof", kind: "document", field: "mileage" });
  if (fuel === "electric" || fuel === "plug_in_hybrid") requests.push({ id: "battery_health_report", kind: "document", field: "fuel" });
  const country: CountryCode | undefined = fields.country?.value;
  if (input.mentionsImport || (country !== undefined && country !== "FR")) requests.push({ id: "import_documents", kind: "document" });
  requests.push({ id: "spare_key", kind: "document" });
  return requests;
}
