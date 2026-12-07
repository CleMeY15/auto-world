import type { MakeId, ModelId } from "@auto-world/vehicle-taxonomy";

/** Maximum accepted listing length, in UTF-16 code units (the unit used by HTML `maxlength`). */
export const LISTING_TEXT_MAX_LENGTH = 20_000;
export const LISTING_PARSER_VERSION = "listing-parser/4";

export type ListingLanguage = "fr" | "de" | "en" | "unknown";

export const LISTING_FIELDS = [
  "make",
  "model",
  "registration",
  "mileage",
  "price",
  "fuel",
  "gearbox",
  "power",
  "body",
  "country",
  "postalCode",
] as const;
export type ListingFieldName = (typeof LISTING_FIELDS)[number];

export type Currency = "EUR" | "CHF" | "GBP" | "KRW" | "USD";
export type FuelType = "petrol" | "diesel" | "hybrid" | "plug_in_hybrid" | "electric" | "lpg" | "cng" | "ethanol" | "hydrogen";
export type Gearbox = "manual" | "automatic";
export type BodyType = "city_car" | "hatchback" | "sedan" | "wagon" | "suv" | "coupe" | "convertible" | "mpv" | "van" | "pickup";
export type CountryCode = "FR" | "DE" | "CH" | "BE" | "LU" | "AT" | "IT" | "ES" | "NL" | "GB" | "KR" | "US";
export type PowerUnit = "kW" | "ch" | "hp";
export type RegistrationKind = "first_registration" | "model_year" | "year";

export interface MakeValue { readonly makeId: MakeId; readonly label: string }
export interface ModelValue { readonly modelId: ModelId; readonly label: string }
export interface RegistrationValue { readonly year: number; readonly month?: number; readonly kind: RegistrationKind }
export interface MileageValue { readonly km: number; readonly declared: { readonly amount: number; readonly unit: "km" | "mi" } }
export interface PriceValue { readonly amountMinor: number; readonly currency: Currency }
export interface PowerValue { readonly kw: number; readonly declared: readonly { readonly amount: number; readonly unit: PowerUnit }[] }

export interface ListingFieldValues {
  readonly make: MakeValue;
  readonly model: ModelValue;
  readonly registration: RegistrationValue;
  readonly mileage: MileageValue;
  readonly price: PriceValue;
  readonly fuel: FuelType;
  readonly gearbox: Gearbox;
  readonly power: PowerValue;
  readonly body: BodyType;
  readonly country: CountryCode;
  readonly postalCode: string;
}

/** A span of the normalized listing text. `excerpt === normalizedText.slice(start, end)`. */
export interface ListingEvidence {
  readonly source: "listing";
  readonly start: number;
  readonly end: number;
  readonly excerpt: string;
  readonly heading?: Pick<ListingEvidence, "start" | "end" | "excerpt">;
  /** Display span and matched value, in UTF-16 offsets into normalizedText. */
  readonly sentence?: {
    readonly start: number;
    readonly end: number;
    readonly excerpt: string;
    readonly valueStart: number;
    readonly valueEnd: number;
    readonly clippedStart: boolean;
    readonly clippedEnd: boolean;
  };
}

/** A value typed by the buyer. It is never presented as declared by the listing. */
export interface UserEvidence {
  readonly source: "user";
  readonly excerpt: string;
}

export type Evidence = ListingEvidence | UserEvidence;

export type ExtractedField<K extends ListingFieldName> =
  | { readonly field: K; readonly origin: "declared"; readonly value: ListingFieldValues[K]; readonly evidence: readonly [ListingEvidence, ...ListingEvidence[]] }
  | { readonly field: K; readonly origin: "confirmed"; readonly value: ListingFieldValues[K]; readonly evidence: readonly [ListingEvidence, ...ListingEvidence[]] }
  | { readonly field: K; readonly origin: "corrected"; readonly value: ListingFieldValues[K]; readonly evidence: readonly [UserEvidence]; readonly replaced: readonly ListingEvidence[] };

export type SuggestionReason = "unlabeled_amount" | "unlabeled_value" | "several_vehicles" | "possibly_not_sold" | "limited_scope" | "restricted_block" | "qualified_price" | "contradictory_price_signal";

export interface ListingSuggestion<K extends ListingFieldName = ListingFieldName> {
  readonly id: string;
  readonly field: K;
  readonly value: ListingFieldValues[K];
  readonly evidence: readonly [ListingEvidence, ...ListingEvidence[]];
  readonly reason: SuggestionReason;
}

export type ListingFields = { readonly [K in ListingFieldName]?: ExtractedField<K> };

export type MissingReason = "absent" | "conflicting" | "ambiguous" | "unrecognized";

export interface MissingField {
  readonly field: ListingFieldName;
  readonly reason: MissingReason;
}

export type ListingCheckId =
  | "mileage_per_year_high"
  | "mileage_per_year_low"
  | "registration_in_future"
  | "registration_outside_model_range"
  | "registration_years_differ"
  | "power_units_mismatch"
  | "price_absent"
  | "price_ambiguous"
  | "price_currency_ambiguous"
  | "price_monthly_only"
  | "conflicting_values"
  | "instruction_like_text";

export interface ListingCheck {
  readonly id: ListingCheckId;
  readonly fields: readonly ListingFieldName[];
  readonly evidence: readonly ListingEvidence[];
  /** Pre-computed numbers for neutral copy. Never contains listing text. */
  readonly params: Readonly<Record<string, number>>;
}

export type ListingRequestId =
  | "ask_make_model"
  | "ask_registration"
  | "ask_mileage"
  | "ask_price"
  | "ask_fuel"
  | "ask_gearbox"
  | "ask_power"
  | "ask_location"
  | "confirm_value"
  | "ask_mileage_history"
  | "ask_owners"
  | "inspection_report"
  | "administrative_status"
  | "registration_certificate"
  | "maintenance_invoices"
  | "timing_belt_proof"
  | "battery_health_report"
  | "import_documents"
  | "spare_key";

export interface ListingRequest {
  readonly id: ListingRequestId;
  readonly multipleValues?: true;
  readonly kind: "question" | "document";
  readonly field?: ListingFieldName;
}

export interface ListingAnalysisV1 {
  readonly schemaVersion: 1;
  readonly parserVersion: typeof LISTING_PARSER_VERSION;
  readonly language: ListingLanguage;
  /** NFKC-normalized, control-stripped text. All listing evidence offsets refer to it. */
  readonly normalizedText: string;
  readonly fields: ListingFields;
  readonly suggestions: readonly ListingSuggestion[];
  readonly missing: readonly MissingField[];
  readonly checks: readonly ListingCheck[];
  readonly requests: readonly ListingRequest[];
  readonly mentionsImport: boolean;
}

export type ListingAnalysisResult =
  | { readonly status: "empty" }
  | { readonly status: "too_long"; readonly length: number; readonly maximum: number }
  | { readonly status: "analyzed"; readonly analysis: ListingAnalysisV1 };

export interface ModelYearRange { readonly from: number; readonly to: number }

export type ListingCorrections = { readonly [K in ListingFieldName]?: { readonly value: ListingFieldValues[K]; readonly input: string; readonly suggestionId?: string } };

export interface ReferenceMonth { readonly year: number; readonly month: number }
