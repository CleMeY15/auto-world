export const workspaceBoundary = {
  name: "@auto-world/listing-parser",
  kind: "package",
  status: "active",
} as const;

export { analyzeListing, evidenceSupports, type AnalyzeListingOptions } from "./analyze.js";
export {
  BODY_TYPES,
  COUNTRY_CODES,
  CURRENCIES,
  FUEL_TYPES,
  GEARBOXES,
  parseCorrection,
  toCorrections,
  type CorrectionInput,
  type CorrectionInputs,
} from "./corrections.js";
export { KW_PER_CH, KW_PER_HP } from "./extract-power.js";
export { parseLocaleNumberHundredths } from "./numbers.js";
export { INSPECTION_AGE_YEARS, MILEAGE_PER_YEAR_HIGH, MILEAGE_PER_YEAR_LOW, TIMING_BELT_KM, registrationAgeMonths } from "./rules.js";
export { SYNTHETIC_LISTING_TAXONOMY, SYNTHETIC_MODEL_YEAR_RANGES } from "./synthetic-taxonomy.js";
export { normalizeListingText } from "./text.js";
export * from "./types.js";
