import { evidence, lastMatch, sentenceEvidence, type TextContext } from "./text.js";
import type { ListingEvidence, ListingFieldName } from "./types.js";

export interface Candidate<T> {
  readonly value: T;
  /** Identity used to decide whether two mentions declare the same value. */
  readonly key: string;
  readonly start: number;
  readonly end: number;
  readonly labelStart?: number;
}

export function admitted<T>(context: TextContext, field: ListingFieldName, candidates: readonly Candidate<T>[]): Candidate<T>[] {
  const admit = context.admit;
  if (admit === undefined) return [...candidates];
  return candidates.flatMap(({ value, key, start, end }) => {
    const attribution = admit(field, { start, end });
    return attribution === false ? [] : [{ value, key, start, end, ...attribution }];
  });
}

export function isLabeled<T>(candidate: Candidate<T>): boolean {
  return candidate.labelStart !== undefined;
}

const MAX_LABELED_SPAN = 90;

export function candidateEvidence<T>(context: TextContext, candidate: Candidate<T>): ListingEvidence {
  const start = candidate.labelStart !== undefined && candidate.end - candidate.labelStart <= MAX_LABELED_SPAN
    ? candidate.labelStart
    : candidate.start;
  const heading = context.headingAt?.(candidate.start);
  return Object.freeze({
    ...evidence(context, start, candidate.end),
    ...(heading ? { heading: evidence(context, heading.start, heading.end) } : {}),
    sentence: sentenceEvidence(context, candidate.start, candidate.end),
  });
}

/**
 * Locates a label and an exclusion in the folded clause prefix. The nearest one
 * wins: "Kilométrage (distribution faite)" keeps the exclusion, while
 * "distribution faite, kilométrage : 85 000 km" never crosses the comma anyway.
 */
export function classifyPrefix(prefix: { readonly text: string; readonly start: number }, label: RegExp, exclusion: RegExp):
  { readonly excluded: boolean; readonly labelStart?: number } {
  const labelMatch = lastMatch(prefix.text, label);
  const exclusionMatch = lastMatch(prefix.text, exclusion);
  // An exclusion that ends after the label starts wins: "ancien prix" is not "prix".
  if (exclusionMatch && (!labelMatch || exclusionMatch.end > labelMatch.index)) return { excluded: true };
  if (labelMatch) return { excluded: false, labelStart: prefix.start + labelMatch.index };
  return { excluded: false };
}

export type Decision<T> =
  | { readonly status: "none" }
  | { readonly status: "value"; readonly value: T; readonly evidence: readonly [ListingEvidence, ...ListingEvidence[]] }
  | { readonly status: "conflicting" | "ambiguous"; readonly groups: readonly (readonly Candidate<T>[])[] };

export function groupByKey<T>(candidates: readonly Candidate<T>[]): readonly (readonly Candidate<T>[])[] {
  const groups = new Map<string, Candidate<T>[]>();
  for (const candidate of candidates) {
    const group = groups.get(candidate.key);
    if (group) group.push(candidate);
    else groups.set(candidate.key, [candidate]);
  }
  return [...groups.values()];
}

/**
 * Labeled mentions take precedence. Distinct labeled values are a contradiction;
 * distinct unlabeled values are an ambiguity. Either way the field is left unknown.
 */
export function decide<T>(context: TextContext, candidates: readonly Candidate<T>[]): Decision<T> {
  const labeled = candidates.filter(isLabeled);
  const pool = labeled.length > 0 ? labeled : candidates;
  if (pool.length === 0) return { status: "none" };
  const groups = groupByKey(pool);
  if (groups.length > 1) return { status: labeled.length > 0 ? "conflicting" : "ambiguous", groups };
  const group = groups[0]!;
  const spans = dedupeEvidence(group.map((candidate) => candidateEvidence(context, candidate)));
  return { status: "value", value: group[0]!.value, evidence: spans };
}

/** Every mention counts equally (keyword fields); labels only widen the evidence span. */
export function decideAll<T>(context: TextContext, candidates: readonly Candidate<T>[]): Decision<T> {
  if (candidates.length === 0) return { status: "none" };
  const groups = groupByKey(candidates);
  if (groups.length > 1) return { status: "conflicting", groups };
  const group = groups[0]!;
  return { status: "value", value: group[0]!.value, evidence: dedupeEvidence(group.map((candidate) => candidateEvidence(context, candidate))) };
}

export function dedupeEvidence(spans: readonly ListingEvidence[]): readonly [ListingEvidence, ...ListingEvidence[]] {
  const seen = new Set<string>();
  const unique: ListingEvidence[] = [];
  for (const span of spans) {
    const key = `${span.start}:${span.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(span);
    if (unique.length === 3) break;
  }
  return unique as unknown as readonly [ListingEvidence, ...ListingEvidence[]];
}
