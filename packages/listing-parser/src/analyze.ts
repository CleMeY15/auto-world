import type { ModelId, TaxonomyReleaseV1 } from "@auto-world/vehicle-taxonomy";

import { attribution } from "./attribution.js";
import { candidateEvidence, type Candidate, type Decision } from "./candidates.js";
import { extractIdentity, identityCandidates, nameMatches } from "./extract-identity.js";
import { extractBody, extractFuel, extractGearbox } from "./extract-keywords.js";
import { extractCountry, extractPostalCode, mentionsImport } from "./extract-location.js";
import { extractMileage } from "./extract-mileage.js";
import { extractPower } from "./extract-power.js";
import { extractPrice } from "./extract-price.js";
import { extractRegistration } from "./extract-registration.js";
import { NUMBER_SOURCE, parseLocaleNumberHundredths } from "./numbers.js";
import { deriveChecks, deriveMissing, deriveRequests } from "./rules.js";
import { createContext, evidence, normalizeListingText, type TextContext } from "./text.js";
import {
  LISTING_FIELDS,
  LISTING_PARSER_VERSION,
  LISTING_TEXT_MAX_LENGTH,
  type CountryCode,
  type ExtractedField,
  type ListingAnalysisResult,
  type ListingAnalysisV1,
  type ListingCheck,
  type ListingCorrections,
  type ListingEvidence,
  type ListingFieldName,
  type ListingFieldValues,
  type ListingFields,
  type ListingSuggestion,
  type MissingReason,
  type ModelYearRange,
  type ReferenceMonth,
} from "./types.js";

export interface AnalyzeListingOptions {
  /** Month used for age-based rules. Passed in so that analysis stays deterministic. */
  readonly reference: ReferenceMonth;
  readonly taxonomy?: TaxonomyReleaseV1;
  readonly modelYearRanges?: ReadonlyMap<ModelId, ModelYearRange>;
  readonly corrections?: ListingCorrections;
}

const INSTRUCTION_LIKE = /(?<![\p{L}])(ignore[sz]?|ignorer|ignoriere|disregard|oublie[sz]?|vergiss)\s+(?:all|toutes|tous|les|the|alle|any|previous|précédentes?|vorherigen?|prior|above|ci-dessus|tes|vos|your|deine|ihre|\s)*(instructions?|consignes?|anweisungen|regeln|rules|prompts?)(?:\s+(?:précédentes?|precedentes?|previous|prior|above|ci-dessus))?|system prompt|prompt système|(?:tu es|vous êtes|you are|du bist)\s+(?:une?|an?|ein|eine|maintenant|now|jetzt)?\s*(?:ia|ai|ki|assistant|assistent|chatbot|language model|modèle de langage)|as an ai|en tant qu'ia|als ki|(?<![\p{L}])chatgpt(?![\p{L}])|(?<![\p{L}])llm(?![\p{L}])|(?:réponds?|répondez|respond|answer|antworte)\s+(?:uniquement|seulement|only|nur)|(?:note|rate|bewerte|évalue)\s+(?:cette|this|dieses?|diese)\s+(?:annonce|voiture|listing|car|auto|fahrzeug|anzeige)|(?:marque|mark|markiere)\s+(?:cette annonce|ce véhicule|this listing|this car|diese anzeige)\s+(?:comme|as|als)/gu;

function instructionChecks(context: TextContext): ListingCheck[] {
  const spans: ListingEvidence[] = [];
  for (const match of context.folded.matchAll(INSTRUCTION_LIKE)) {
    spans.push(evidence(context, match.index, match.index + match[0].length));
    if (spans.length === 3) break;
  }
  return spans.length === 0 ? [] : [{ id: "instruction_like_text", fields: [], evidence: spans, params: {} }];
}

const NUMBER = new RegExp(NUMBER_SOURCE, "gu");

function numbersIn(excerpt: string): number[] {
  return [...excerpt.matchAll(NUMBER)].flatMap((match) => {
    const hundredths = parseLocaleNumberHundredths(match[0]);
    return hundredths === undefined ? [] : [hundredths / 100];
  });
}

/**
 * Zero-invention guard: a declared value must be readable from its own excerpts.
 * Any field that fails is dropped rather than shown.
 */
export function evidenceSupports<K extends ListingFieldName>(field: K, value: ListingFieldValues[K], excerpts: readonly string[], taxonomy?: TaxonomyReleaseV1): boolean {
  if (excerpts.length === 0 || excerpts.some((excerpt) => excerpt.trim() === "")) return false;
  const joined = excerpts.join("\n");
  const numbers = numbersIn(joined);
  switch (field) {
    case "mileage": {
      const declared = (value as ListingFieldValues["mileage"]).declared.amount;
      return numbers.some((amount) => amount === declared || amount * 1000 === declared);
    }
    case "price": {
      const price = value as ListingFieldValues["price"];
      const major = price.currency === "KRW" ? price.amountMinor : price.amountMinor / 100;
      return numbers.some((amount) => Math.abs(amount - major) < 0.005 || amount * 10_000 === major);
    }
    case "registration":
      return joined.includes(String((value as ListingFieldValues["registration"]).year));
    case "power":
      return (value as ListingFieldValues["power"]).declared.every((item) => numbers.includes(item.amount));
    case "postalCode":
      return joined.includes(value as string);
    case "make":
    case "model":
      return taxonomy !== undefined && nameMatches(taxonomy, value as ListingFieldValues["make"] | ListingFieldValues["model"], joined);
    default:
      return /\p{L}/u.test(joined);
  }
}

interface Extraction {
  readonly fields: Partial<Record<ListingFieldName, ExtractedField<ListingFieldName>>>;
  readonly checks: ListingCheck[];
  readonly reasons: Map<ListingFieldName, MissingReason>;
  readonly decisions: Map<ListingFieldName, Decision<ListingFieldValues[ListingFieldName]>>;
}

function record<K extends ListingFieldName>(
  context: TextContext,
  extraction: Extraction,
  field: K,
  decision: Decision<ListingFieldValues[K]>,
  options: { readonly checkOnConflict?: boolean } = {},
): void {
  extraction.decisions.set(field, decision);
  if (decision.status === "value") {
    (extraction.fields as Record<string, unknown>)[field] = Object.freeze({ field, origin: "declared", value: decision.value, evidence: Object.freeze(decision.evidence) });
    return;
  }
  if (decision.status === "none") return;
  extraction.reasons.set(field, decision.status);
  if (options.checkOnConflict === false || decision.groups.length === 0) return;
  const spans = decision.groups.slice(0, 3).map((group: readonly Candidate<ListingFieldValues[K]>[]) => candidateEvidence(context, group[0]!));
  extraction.checks.push({ id: "conflicting_values", fields: [field], evidence: spans, params: { count: decision.groups.length } });
}

function extract(context: TextContext, options: AnalyzeListingOptions, candidates: ReturnType<typeof identityCandidates>, declaredCountry?: CountryCode): Extraction {
  const extraction: Extraction = { fields: {}, checks: [], reasons: new Map(), decisions: new Map() };
  const identity = extractIdentity(context, candidates);
  record(context, extraction, "make", identity.make);
  record(context, extraction, "model", identity.model);
  if (identity.make.status === "none" && candidates.orphanModel) extraction.reasons.set("make", "unrecognized");

  const registration = extractRegistration(context, options.reference);
  record(context, extraction, "registration", registration.decision);
  if (registration.yearsDiffer) {
    extraction.checks.push({
      id: "registration_years_differ",
      fields: ["registration"],
      evidence: registration.yearsDiffer.evidence,
      params: { first: registration.yearsDiffer.years[0], second: registration.yearsDiffer.years[1] },
    });
  }

  record(context, extraction, "mileage", extractMileage(context));

  record(context, extraction, "country", extractCountry(context));
  const priceCountry = context.admit === undefined ? declaredCountry : (extraction.fields as ListingFields).country?.value;
  const price = extractPrice(context, priceCountry);
  extraction.decisions.set("price", price.decision);
  if (price.decision.status === "ambiguous") {
    extraction.reasons.set("price", "ambiguous");
    const spans = price.decision.groups.slice(0, 3).map((group) => candidateEvidence(context, group[0]!));
    extraction.checks.push({ id: "price_ambiguous", fields: ["price"], evidence: spans, params: { count: price.decision.groups.length } });
  } else {
    record(context, extraction, "price", price.decision);
  }
  if (price.decision.status === "none") {
    if (price.currencyAmbiguous.length > 0) {
      extraction.reasons.set("price", "ambiguous");
      const count = new Set(price.currencyAmbiguous.map((candidate) => candidate.value.amountMinor)).size;
      extraction.checks.push({ id: "price_currency_ambiguous", fields: ["price"], evidence: price.currencyAmbiguous.slice(0, 2).map((candidate) => candidateEvidence(context, candidate)), params: { count } });
    } else if (price.monthlyOnly) {
      extraction.checks.push({ id: "price_monthly_only", fields: ["price"], evidence: [], params: {} });
    } else {
      extraction.checks.push({ id: "price_absent", fields: ["price"], evidence: [], params: {} });
    }
  }

  record(context, extraction, "fuel", extractFuel(context));
  record(context, extraction, "gearbox", extractGearbox(context));

  const power = extractPower(context);
  record(context, extraction, "power", power.decision);
  if (power.mismatch) {
    extraction.checks.push({
      id: "power_units_mismatch",
      fields: ["power"],
      evidence: power.mismatch.evidence,
      params: { kw: power.mismatch.kw, declared: power.mismatch.ch, expected: Math.round(power.mismatch.kw / (power.mismatch.unit === "hp" ? 0.745699872 : 0.73549875)), hp: power.mismatch.unit === "hp" ? 1 : 0 },
    });
  }

  record(context, extraction, "body", extractBody(context));
  const postal = extractPostalCode(context);
  record(context, extraction, "postalCode", postal.decision);
  if (extraction.fields.country === undefined && !extraction.reasons.has("country") && postal.countryHint && postal.decision.status === "value") {
    record(context, extraction, "country", { status: "value", value: postal.countryHint, evidence: postal.decision.evidence });
  }

  return extraction;
}

function applyGuard(context: TextContext, fields: Extraction["fields"], taxonomy?: TaxonomyReleaseV1): void {
  for (const field of LISTING_FIELDS) {
    const extracted = fields[field];
    if (extracted === undefined || extracted.origin !== "declared") continue;
    const consistent = extracted.evidence.every((span) => span.start >= 0 && span.end <= context.text.length && span.start < span.end && context.text.slice(span.start, span.end) === span.excerpt);
    if (!consistent || !evidenceSupports(field, extracted.value as never, extracted.evidence.map((span) => span.excerpt), taxonomy)) {
      delete fields[field];
    }
  }
}

function collectSuggestions(
  context: TextContext,
  extraction: Extraction,
  broad: Extraction,
  scope: ReturnType<typeof attribution>,
  taxonomy: TaxonomyReleaseV1 | undefined,
): ListingSuggestion[] {
  const suggestions: ListingSuggestion[] = [];
  const offset = context.text.search(/\S/u);
  for (const field of LISTING_FIELDS) {
    const declared = extraction.fields[field];
    const decision = broad.decisions.get(field);
    if (!decision || decision.status === "none") continue;
    const options = decision.status === "value" ? [decision] : decision.groups.map((group) => ({
      value: group[0]!.value,
      evidence: [candidateEvidence(context, group[0]!)] as const,
    }));
    for (const option of options.slice(0, 3)) {
      if (declared && JSON.stringify(declared.value) === JSON.stringify(option.value)) continue;
      if (!evidenceSupports(field, option.value as never, option.evidence.map((span) => span.excerpt), taxonomy)) continue;
      const span = option.evidence[0];
      suggestions.push(Object.freeze({
        id: `${field}:${span.start - offset}:${span.end - offset}`,
        field,
        value: option.value,
        evidence: option.evidence,
        reason: scope.reason(field, span),
      }));
    }
    if (!declared && !extraction.reasons.has(field) && suggestions.some((suggestion) => suggestion.field === field)) {
      extraction.reasons.set(field, "ambiguous");
    }
  }
  return suggestions;
}

function applyCorrections(extraction: Extraction, suggestions: readonly ListingSuggestion[], corrections: ListingCorrections | undefined): void {
  if (corrections === undefined) return;
  for (const field of LISTING_FIELDS) {
    const correction = corrections[field];
    if (correction === undefined) continue;
    if (correction.suggestionId !== undefined) {
      const match = suggestions.find((suggestion) => suggestion.id === correction.suggestionId && suggestion.field === field);
      if (!match) continue;
      (extraction.fields as Record<string, unknown>)[field] = Object.freeze({
        field, origin: "confirmed", value: match.value, evidence: match.evidence,
      });
    } else {
      const input = correction.input.normalize("NFKC").replace(/\p{C}/gu, " ").trim().slice(0, 120);
      const previous = extraction.fields[field];
      (extraction.fields as Record<string, unknown>)[field] = Object.freeze({
        field,
        origin: "corrected",
        value: correction.value,
        evidence: Object.freeze([Object.freeze({ source: "user", excerpt: input })]),
        replaced: previous?.origin === "declared" ? previous.evidence : Object.freeze([]),
      });
    }
    extraction.reasons.delete(field);
    // A buyer correction settles the field: its extraction-level doubts no longer apply.
    for (let index = extraction.checks.length - 1; index >= 0; index--) {
      const check = extraction.checks[index]!;
      if (check.id !== "instruction_like_text" && check.fields.length === 1 && check.fields[0] === field) extraction.checks.splice(index, 1);
      else if (check.id === "power_units_mismatch" && field === "power") extraction.checks.splice(index, 1);
    }
  }
  if (corrections.make && extraction.fields.model?.origin === "declared" && corrections.model === undefined) {
    delete extraction.fields.model;
  }
}

export function analyzeListing(raw: string, options: AnalyzeListingOptions): ListingAnalysisResult {
  if (typeof raw !== "string") return { status: "empty" };
  if (raw.length > LISTING_TEXT_MAX_LENGTH) return { status: "too_long", length: raw.length, maximum: LISTING_TEXT_MAX_LENGTH };
  const text = normalizeListingText(raw);
  if (text.trim() === "") return { status: "empty" };
  const initialContext = createContext(text);
  const candidates = identityCandidates(initialContext, options.taxonomy);
  const scope = attribution(initialContext, candidates);
  const context = { ...initialContext, headingAt: scope.headingAt };
  const extraction = extract({ ...context, admit: scope.admit }, options, candidates);
  const broad = extract(context, options, candidates, (extraction.fields as ListingFields).country?.value);
  applyGuard(context, extraction.fields, options.taxonomy);
  const suggestions = collectSuggestions(context, extraction, broad, scope, options.taxonomy);
  if (suggestions.some((suggestion) => suggestion.field === "price")) {
    const absent = extraction.checks.findIndex((check) => check.id === "price_absent");
    if (absent >= 0) extraction.checks.splice(absent, 1);
  }
  extraction.checks.push(...instructionChecks(context));
  applyCorrections(extraction, suggestions, options.corrections);
  const fields = extraction.fields as ListingFields;
  const importMentioned = mentionsImport(context);
  const derivation = {
    fields,
    extractionChecks: extraction.checks,
    reasons: extraction.reasons,
    reference: options.reference,
    mentionsImport: importMentioned,
    ...(options.modelYearRanges ? { modelYearRanges: options.modelYearRanges } : {}),
  };
  const checks = deriveChecks(derivation);
  const missing = deriveMissing(fields, extraction.reasons);
  const requests = deriveRequests(derivation, checks, missing, suggestions);
  const analysis: ListingAnalysisV1 = {
    schemaVersion: 1,
    parserVersion: LISTING_PARSER_VERSION,
    language: context.language,
    normalizedText: text,
    fields: Object.freeze({ ...fields }),
    suggestions: Object.freeze(suggestions.filter((suggestion) => {
      const origin = fields[suggestion.field]?.origin;
      return origin === undefined || origin === "declared";
    })),
    missing: Object.freeze(missing),
    checks: Object.freeze(checks),
    requests: Object.freeze(requests),
    mentionsImport: importMentioned,
  };
  return { status: "analyzed", analysis: Object.freeze(analysis) };
}
