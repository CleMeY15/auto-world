import {
  analyzeListing,
  SYNTHETIC_LISTING_TAXONOMY,
  SYNTHETIC_MODEL_YEAR_RANGES,
  toCorrections,
  type CorrectionInputs,
  type ListingAnalysisResult,
  type ReferenceMonth,
} from "@auto-world/listing-parser";

/** The demonstration taxonomy is fictitious: real makes are reported as not recognized. */
export const ANALYSER_TAXONOMY = SYNTHETIC_LISTING_TAXONOMY;

export function referenceMonth(date: Date): ReferenceMonth {
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

/**
 * Runs the deterministic parser, then applies the buyer's corrections. Corrections are
 * parsed again here so that stored input is never trusted as a typed value.
 */
export function runAnalysis(text: string, reference: ReferenceMonth, inputs: CorrectionInputs = {}): ListingAnalysisResult {
  const options = { reference, taxonomy: ANALYSER_TAXONOMY, modelYearRanges: SYNTHETIC_MODEL_YEAR_RANGES };
  const base = analyzeListing(text, options);
  if (base.status !== "analyzed" || Object.keys(inputs).length === 0) return base;
  const declaredMakeId = base.analysis.fields.make?.value.makeId;
  const corrections = toCorrections(inputs, { taxonomy: ANALYSER_TAXONOMY, reference, suggestions: base.analysis.suggestions, ...(declaredMakeId === undefined ? {} : { declaredMakeId }) });
  return analyzeListing(text, { ...options, corrections });
}

export type AnalysisOutcome = "success" | "partial" | "empty" | "too_long";

export function analysisOutcome(result: ListingAnalysisResult): AnalysisOutcome {
  if (result.status === "too_long") return "too_long";
  if (result.status === "empty") return "empty";
  const declared = Object.keys(result.analysis.fields).length;
  if (declared === 0 && result.analysis.suggestions.length === 0) return "empty";
  return result.analysis.missing.length === 0 ? "success" : "partial";
}
