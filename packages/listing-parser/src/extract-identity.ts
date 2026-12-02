import type { TaxonomyReleaseV1 } from "@auto-world/vehicle-taxonomy";

import { candidateEvidence, dedupeEvidence, groupByKey, type Candidate, type Decision } from "./candidates.js";
import { clausePrefix, escapeRegExp, foldForMatch, normalizeListingText, type TextContext } from "./text.js";
import type { MakeValue, ModelValue } from "./types.js";

const OTHER_VEHICLE = /(?<![\p{L}])(comme|comme une?|tel(?:le)? qu'une?|plutôt qu'une?|qu'une?|que la|que ma|que mon|contre|échange|echange|reprise|ancienne?|précédente?|mon autre|ma précédente|pas une?|ni|ou|vs|versus|like|than|instead of|unlike|trade|swap|part-exchange|previous|old|my other|not an?|wie|als|statt|anstatt|tausch|inzahlungnahme|vorher|früher|kein|keine|nicht|passend für|compatible|für|for|pour|fits)\s*(?:une?|la|le|les|ma|mon|the|an?|der|die|das|einen?|meine?n?)?\s*$/u;

interface NameMatcher<T> { readonly value: T; readonly pattern: RegExp }

function matcher<T>(value: T, names: readonly string[]): NameMatcher<T> {
  const alternatives = names
    .map((name) => foldForMatch(name.normalize("NFKC")).trim())
    .filter((name) => name.length > 0)
    .sort((a, b) => b.length - a.length)
    .map((name) => escapeRegExp(name).replace(/\s+/gu, "[\\s-]+"));
  return { value, pattern: new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join("|")})(?![\\p{L}\\p{N}])`, "gu") };
}

/** Compiled once per taxonomy release; matching is then linear in the listing length per name. */
export interface IdentityIndex {
  readonly makes: readonly NameMatcher<MakeValue>[];
  readonly models: ReadonlyMap<string, readonly NameMatcher<ModelValue>[]>;
}

const indexCache = new WeakMap<TaxonomyReleaseV1, IdentityIndex>();

export function identityIndex(release: TaxonomyReleaseV1): IdentityIndex {
  const cached = indexCache.get(release);
  if (cached) return cached;
  const makes = release.makes.map((make) => matcher(
    Object.freeze({ makeId: make.makeId, label: make.primaryName.value }),
    [make.primaryName.value, ...make.aliases.map((alias) => alias.value)],
  ));
  const models = new Map<string, NameMatcher<ModelValue>[]>();
  for (const model of release.models) {
    const list = models.get(model.makeId) ?? [];
    list.push(matcher(Object.freeze({ modelId: model.modelId, label: model.primaryName.value }), [model.primaryName.value, ...model.aliases.map((alias) => alias.value)]));
    models.set(model.makeId, list);
  }
  const index = { makes, models };
  indexCache.set(release, index);
  return index;
}

function mentions<T>(context: TextContext, matchers: readonly NameMatcher<T>[], key: (value: T) => string): Candidate<T>[] {
  const found: Candidate<T>[] = [];
  for (const { value, pattern } of matchers) {
    for (const match of context.folded.matchAll(pattern)) {
      const start = match.index;
      if (OTHER_VEHICLE.test(clausePrefix(context, start, 30).text)) continue;
      found.push({ value, key: key(value), start, end: start + match[0].length });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

function choose<T>(context: TextContext, candidates: readonly Candidate<T>[]): Decision<T> {
  if (candidates.length === 0) return { status: "none" };
  const inTitle = candidates.filter((candidate) => candidate.start < context.firstLineEnd);
  const titleGroups = groupByKey(inTitle);
  const groups = titleGroups.length === 1 ? groupByKey(candidates).filter((group) => group[0]!.key === titleGroups[0]![0]!.key) : groupByKey(candidates);
  if (groups.length > 1) return { status: "conflicting", groups };
  const group = groups[0]!;
  return { status: "value", value: group[0]!.value, evidence: dedupeEvidence(group.map((candidate) => candidateEvidence(context, candidate))) };
}

export interface IdentityExtraction {
  readonly make: Decision<MakeValue>;
  readonly model: Decision<ModelValue>;
  /** A model name was found for a make that the listing does not name. */
  readonly orphanModel: boolean;
}

export function extractIdentity(context: TextContext, release: TaxonomyReleaseV1 | undefined): IdentityExtraction {
  if (release === undefined) return { make: { status: "none" }, model: { status: "none" }, orphanModel: false };
  const index = identityIndex(release);
  const make = choose(context, mentions(context, index.makes, (value) => value.makeId));
  if (make.status !== "value") {
    const anyModel = [...index.models.values()].some((list) => mentions(context, list, (value) => value.modelId).length > 0);
    return { make, model: { status: "none" }, orphanModel: anyModel };
  }
  const model = choose(context, mentions(context, index.models.get(make.value.makeId) ?? [], (value) => value.modelId));
  return { make, model, orphanModel: false };
}

/** True when the excerpt names this exact make or model (zero-invention guard). */
export function nameMatches(release: TaxonomyReleaseV1, value: MakeValue | ModelValue, excerpt: string): boolean {
  const folded = foldForMatch(normalizeListingText(excerpt));
  const index = identityIndex(release);
  const matchers = "makeId" in value
    ? index.makes.filter((item) => item.value.makeId === value.makeId)
    : [...index.models.values()].flat().filter((item) => item.value.modelId === value.modelId);
  return matchers.some(({ pattern }) => new RegExp(pattern.source, "u").test(folded));
}

