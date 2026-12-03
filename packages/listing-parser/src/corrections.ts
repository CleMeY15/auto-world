import { findTaxonomyMake, findTaxonomyModel, type MakeId, type ModelId, type TaxonomyReleaseV1 } from "@auto-world/vehicle-taxonomy";

import { KW_PER_CH } from "./extract-power.js";
import { NUMBER_SOURCE, parseLocaleNumberHundredths } from "./numbers.js";
import { LISTING_FIELDS, type BodyType, type CountryCode, type Currency, type FuelType, type Gearbox, type ListingCorrections, type ListingFieldName, type ListingFieldValues, type ListingSuggestion, type ReferenceMonth } from "./types.js";

export const FUEL_TYPES: readonly FuelType[] = ["petrol", "diesel", "hybrid", "plug_in_hybrid", "electric", "lpg", "cng", "ethanol", "hydrogen"];
export const GEARBOXES: readonly Gearbox[] = ["manual", "automatic"];
export const BODY_TYPES: readonly BodyType[] = ["city_car", "hatchback", "sedan", "wagon", "suv", "coupe", "convertible", "mpv", "van", "pickup"];
export const COUNTRY_CODES: readonly CountryCode[] = ["FR", "DE", "CH", "BE", "LU", "AT", "IT", "ES", "NL", "GB", "KR", "US"];
export const CURRENCIES: readonly Currency[] = ["EUR", "CHF", "GBP", "KRW", "USD"];

/** What the buyer typed or chose. Stored as-is and parsed again on every read. */
export interface CorrectionInput {
  readonly text: string;
  readonly option?: string;
  readonly suggestionId?: string;
}

export type CorrectionInputs = { readonly [K in ListingFieldName]?: CorrectionInput };

const MAX_INPUT = 40;
const SINGLE_NUMBER = new RegExp(`^\\s*(${NUMBER_SOURCE})\\s*([\\p{L}.]*)\\s*$`, "u");

function single(text: string): { readonly hundredths: number; readonly unit: string } | undefined {
  if (text.length > MAX_INPUT) return undefined;
  const match = SINGLE_NUMBER.exec(text.normalize("NFKC").toLowerCase());
  if (!match) return undefined;
  const hundredths = parseLocaleNumberHundredths(match[1]!);
  return hundredths === undefined ? undefined : { hundredths, unit: match[2] ?? "" };
}

function oneOf<T extends string>(values: readonly T[], option: string | undefined): T | undefined {
  return values.find((value) => value === option);
}

type Parsed<K extends ListingFieldName> = { readonly value: ListingFieldValues[K]; readonly input: string } | undefined;

/** Parses one buyer correction; returns undefined for anything that is not a clear value. */
export function parseCorrection<K extends ListingFieldName>(
  field: K,
  input: CorrectionInput,
  context: { readonly taxonomy?: TaxonomyReleaseV1; readonly reference: ReferenceMonth; readonly makeId?: string },
): Parsed<K> {
  if (input?.suggestionId !== undefined) return undefined;
  if (typeof input?.text !== "string" || (input.option !== undefined && typeof input.option !== "string")) return undefined;
  const text = input.text.trim();
  const result = ((): { readonly value: unknown; readonly input: string } | undefined => {
    switch (field) {
      case "mileage": {
        const parsed = single(text);
        if (!parsed || parsed.hundredths % 100 !== 0 || !["", "km", "kms", "mi", "miles"].includes(parsed.unit)) return undefined;
        const amount = parsed.hundredths / 100;
        const unit = parsed.unit.startsWith("mi") ? "mi" as const : "km" as const;
        const km = unit === "mi" ? Math.round(amount * 1.609344) : amount;
        if (km > 1_500_000) return undefined;
        return { value: { km, declared: { amount, unit } }, input: text };
      }
      case "price": {
        const parsed = single(text);
        const currency = oneOf(CURRENCIES, input.option);
        if (!parsed || !currency || !["", "€", "eur", "euros", "chf", "£", "gbp", "krw", "₩", "usd", "$"].includes(parsed.unit)) return undefined;
        if (parsed.hundredths <= 0 || parsed.hundredths > 1_000_000_000_000) return undefined;
        if (currency === "KRW" && parsed.hundredths % 100 !== 0) return undefined;
        return { value: { amountMinor: currency === "KRW" ? parsed.hundredths / 100 : parsed.hundredths, currency }, input: text };
      }
      case "registration": {
        const match = /^(?:(\d{1,2})\s*[/.-]\s*)?(\d{4})$/u.exec(text);
        if (!match) return undefined;
        const year = Number(match[2]);
        const month = match[1] === undefined ? undefined : Number(match[1]);
        if (year < 1950 || year > context.reference.year + 1 || (month !== undefined && (month < 1 || month > 12))) return undefined;
        return { value: { year, ...(month === undefined ? {} : { month }), kind: "first_registration" }, input: text };
      }
      case "power": {
        const parsed = single(text);
        const unit = input.option === "kW" ? "kW" as const : input.option === "ch" ? "ch" as const : undefined;
        if (!parsed || !unit || parsed.hundredths % 100 !== 0 || !["", "kw", "ch", "ps"].includes(parsed.unit)) return undefined;
        const amount = parsed.hundredths / 100;
        if (amount < 1 || amount > 2_000) return undefined;
        return { value: { kw: unit === "kW" ? amount : Math.round(amount * KW_PER_CH), declared: [{ amount, unit }] }, input: text };
      }
      case "postalCode":
        return /^\d{4,5}$/u.test(text) ? { value: text, input: text } : undefined;
      case "fuel": {
        const value = oneOf(FUEL_TYPES, input.option);
        return value ? { value, input: value } : undefined;
      }
      case "gearbox": {
        const value = oneOf(GEARBOXES, input.option);
        return value ? { value, input: value } : undefined;
      }
      case "body": {
        const value = oneOf(BODY_TYPES, input.option);
        return value ? { value, input: value } : undefined;
      }
      case "country": {
        const value = oneOf(COUNTRY_CODES, input.option);
        return value ? { value, input: value } : undefined;
      }
      case "make": {
        if (!context.taxonomy || input.option === undefined) return undefined;
        const found = findTaxonomyMake(context.taxonomy, input.option as MakeId);
        return found.status === "found" ? { value: { makeId: found.data.makeId, label: found.data.primaryName.value }, input: found.data.primaryName.value } : undefined;
      }
      case "model": {
        if (!context.taxonomy || input.option === undefined) return undefined;
        const found = findTaxonomyModel(context.taxonomy, input.option as ModelId);
        if (found.status !== "found" || (context.makeId !== undefined && found.data.makeId !== context.makeId)) return undefined;
        return { value: { modelId: found.data.modelId, label: found.data.primaryName.value }, input: found.data.primaryName.value };
      }
      default:
        return undefined;
    }
  })();
  return result as Parsed<K>;
}

/** Re-parses stored inputs; invalid entries are dropped, never trusted. */
export function toCorrections(
  inputs: CorrectionInputs,
  context: { readonly taxonomy?: TaxonomyReleaseV1; readonly reference: ReferenceMonth; readonly declaredMakeId?: string; readonly suggestions?: readonly ListingSuggestion[] },
): ListingCorrections {
  const corrections: Record<string, unknown> = {};
  let makeId = context.declaredMakeId;
  for (const field of LISTING_FIELDS) {
    const input = Object.hasOwn(inputs, field) ? inputs[field] : undefined;
    if (input === undefined) continue;
    const match = input.suggestionId === undefined ? undefined : context.suggestions?.find((item) => item.id === input.suggestionId && item.field === field);
    const parsed = match
      ? { value: match.value, input: match.evidence[0].excerpt, suggestionId: match.id }
      : parseCorrection(field, input, { ...context, ...(makeId === undefined ? {} : { makeId }) });
    if (!parsed) continue;
    if (field === "make" && typeof parsed.value === "object" && "makeId" in parsed.value) makeId = parsed.value.makeId;
    if (field === "model" && makeId !== undefined && typeof parsed.value === "object" && "modelId" in parsed.value) {
      const { modelId } = parsed.value;
      if (!context.taxonomy?.models.some((model) => model.modelId === modelId && model.makeId === makeId)) continue;
    }
    corrections[field] = parsed;
  }
  return corrections as ListingCorrections;
}
