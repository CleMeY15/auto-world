import type { TaxonomyReleaseV1 } from "@auto-world/vehicle-taxonomy";

import { admitted, candidateEvidence, dedupeEvidence, groupByKey, type Candidate, type Decision } from "./candidates.js";
import { escapeRegExp, foldForMatch, normalizeListingText, type TextContext } from "./text.js";
import type { MakeValue, ModelValue } from "./types.js";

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
      found.push({ value, key: key(value), start, end: start + match[0].length });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

function choose<T>(context: TextContext, candidates: readonly Candidate<T>[]): Decision<T> {
  if (candidates.length === 0) return { status: "none" };
  const groups = groupByKey(candidates);
  if (groups.length > 1) return { status: "conflicting", groups };
  const group = groups[0]!;
  return { status: "value", value: group[0]!.value, evidence: dedupeEvidence(group.map((candidate) => candidateEvidence(context, candidate))) };
}

export function identityCandidates(context: TextContext, release: TaxonomyReleaseV1 | undefined) {
  const index = release === undefined ? undefined : identityIndex(release);
  const makes = mentions(context, index?.makes ?? [], (value) => value.makeId);
  const makeIds = [...new Set(makes.map((make) => make.value.makeId))];
  const models = makeIds.flatMap((id) => mentions(context, index?.models.get(id) ?? [], (value) => value.modelId));
  const orphanModel = makeIds.length === 0 && [...(index?.models.values() ?? [])].some((list) =>
    mentions(context, list, (value) => value.modelId).length > 0);
  return { makes, models, orphanModel, severalVehicles: makeIds.length > 1 || new Set(models.map((model) => model.key)).size > 1 };
}

export function extractIdentity(context: TextContext, { makes, models }: ReturnType<typeof identityCandidates>) {
  return {
    make: choose(context, admitted(context, "make", makes)),
    model: choose(context, admitted(context, "model", models)),
  };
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

