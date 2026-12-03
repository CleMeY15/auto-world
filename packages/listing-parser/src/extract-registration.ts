import { admitted, candidateEvidence, dedupeEvidence, type Candidate, type Decision } from "./candidates.js";
import { clausePrefix, lastMatch, type TextContext } from "./text.js";
import type { ListingEvidence, ListingLanguage, ReferenceMonth, RegistrationKind, RegistrationValue } from "./types.js";

const MONTHS: readonly (readonly [string, number])[] = [
  ["janvier", 1], ["janv", 1], ["januar", 1], ["january", 1], ["jan", 1],
  ["février", 2], ["fevrier", 2], ["févr", 2], ["fevr", 2], ["februar", 2], ["february", 2], ["feb", 2], ["fév", 2],
  ["mars", 3], ["märz", 3], ["maerz", 3], ["mrz", 3], ["march", 3], ["mar", 3],
  ["avril", 4], ["avr", 4], ["april", 4], ["apr", 4],
  ["mai", 5], ["may", 5],
  ["juin", 6], ["juni", 6], ["june", 6], ["jun", 6],
  ["juillet", 7], ["juil", 7], ["juli", 7], ["july", 7], ["jul", 7],
  ["août", 8], ["aout", 8], ["august", 8], ["aug", 8],
  ["septembre", 9], ["september", 9], ["sept", 9], ["sep", 9],
  ["octobre", 10], ["oktober", 10], ["october", 10], ["okt", 10], ["oct", 10],
  ["novembre", 11], ["november", 11], ["nov", 11],
  ["décembre", 12], ["decembre", 12], ["dezember", 12], ["december", 12], ["déc", 12], ["dez", 12], ["dec", 12],
];
const MONTH_BY_NAME = new Map(MONTHS);
const MONTH_SOURCE = [...MONTH_BY_NAME.keys()].sort((a, b) => b.length - a.length).join("|");
const YEAR = "(?:19|20)\\d{2}";

const DATEISH = new RegExp(
  `(?<![\\p{N}\\p{L}])(?:\\d{1,2}[/.-]\\d{1,2}[/.-]${YEAR}|${YEAR}-\\d{1,2}(?:-\\d{1,2})?|\\d{1,2}[/.-]${YEAR}|(?:\\d{1,2}\\.?\\s+)?(?:${MONTH_SOURCE})\\.?\\s+${YEAR}|${YEAR})(?![\\p{N}\\p{L}])`,
  "gu",
);
const DMY = new RegExp(`^(\\d{1,2})[/.-](\\d{1,2})[/.-](${YEAR})$`, "u");
const ISO = new RegExp(`^(${YEAR})-(\\d{1,2})(?:-(\\d{1,2}))?$`, "u");
const MY = new RegExp(`^(\\d{1,2})[/.-](${YEAR})$`, "u");
const NAMED = new RegExp(`^(?:(\\d{1,2})\\.?\\s+)?(${MONTH_SOURCE})\\.?\\s+(${YEAR})$`, "u");

const GAP = "[\\s:=.\\-–]*(?:(?:le|en|in|im|am|on|du|des|depuis|since|seit|ab)\\s+)?";
const FIRST_REGISTRATION = new RegExp(
  `(?:mise en circulation|mise en service|(?<![\\p{L}])mec|1(?:ère|ere|re|è|er)\\s?immat(?:riculation)?\\.?|premi[eè]re immatriculation|date d'immatriculation|immatricul[ée]e?|erstzulassung|inverkehrsetzung|(?<![\\p{L}])ez|erstzul\\.?|zugelassen|registration(?=\\s*:)|immatriculation(?=\\s*:)|first registration|first registered|date of first registration|(?<![\\p{L}])registered|(?<![\\p{L}])reg(?:istration)? date)${GAP}$`,
  "u",
);
const MODEL_YEAR = new RegExp(`(?:année[- ]mod[èe]le|millésime|millesime|modelljahr|model year|(?<![\\p{L}])my)${GAP}$`, "u");
const YEAR_LABEL = new RegExp(`(?<![\\p{L}])(?:année|annee|baujahr|bj\\.?|jahrgang|year|de|d'|aus|von|from|du|modèle|modell|model|vintage)[\\s:=.\\-–]*$`, "u");
const EXCLUSION = /(?<![\p{L}])(contrôle technique|controle technique|ct|tüv|hu|mot|garantie|warranty|gewährleistung|valable|gültig|bis|jusqu'(?:en|au|à)?|until|till|valid|expire|facture|rechnung|invoice|révision|entretien|service|serviced|inspektion|vidange|courroie|distribution|zahnriemen|depuis|seit|since|propriétaire|owner|besitzer|achetée?|gekauft|bought|purchased|pneus|reifen|tyres|tires|batterie|nouveau|nouvelle|prochain|prochaine|next|nächste|carnet|scheckheft|remplacée?|changée?|gewechselt|replaced|faite?|done)(?![\p{L}])/gu;
const UNIT_AFTER = /^\s?(km|kms|€|eur|euros?|chf|£|\$|cc|cm|ch|cv|kw|ps|hp|mm|kg|l(?![\p{L}])|places|tkm|miles|mi(?![\p{L}]))/u;

function parseDate(token: string, language: ListingLanguage): { readonly year: number; readonly month?: number } | undefined {
  let match = DMY.exec(token);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = Number(match[3]);
    let month: number | undefined;
    if (first > 12 && second <= 12) month = second;
    else if (second > 12 && first <= 12) month = first;
    // Day and month are both possible: only French or German listings settle the order.
    else if (first <= 12 && second <= 12) month = language === "fr" || language === "de" || first === second ? second : undefined;
    if (first > 31 || second > 31) return undefined;
    return month === undefined ? { year } : { year, month };
  }
  match = ISO.exec(token);
  if (match) {
    const month = Number(match[2]);
    return month >= 1 && month <= 12 ? { year: Number(match[1]), month } : undefined;
  }
  match = MY.exec(token);
  if (match) {
    const month = Number(match[1]);
    return month >= 1 && month <= 12 ? { year: Number(match[2]), month } : undefined;
  }
  match = NAMED.exec(token);
  if (match) return { year: Number(match[3]), month: MONTH_BY_NAME.get(match[2]!)! };
  return /^\d{4}$/u.test(token) ? { year: Number(token) } : undefined;
}

type KindDecision = Decision<RegistrationValue>;

function decideKind(context: TextContext, candidates: readonly Candidate<RegistrationValue>[]): KindDecision {
  if (candidates.length === 0) return { status: "none" };
  const years = new Map<number, Candidate<RegistrationValue>[]>();
  for (const candidate of candidates) {
    const group = years.get(candidate.value.year) ?? [];
    group.push(candidate);
    years.set(candidate.value.year, group);
  }
  if (years.size > 1) return { status: "conflicting", groups: [...years.values()] };
  const months = new Set(candidates.flatMap((candidate) => candidate.value.month === undefined ? [] : [candidate.value.month]));
  if (months.size > 1) {
    const byMonth = new Map<number, Candidate<RegistrationValue>[]>();
    for (const candidate of candidates) {
      if (candidate.value.month === undefined) continue;
      byMonth.set(candidate.value.month, [...(byMonth.get(candidate.value.month) ?? []), candidate]);
    }
    return { status: "conflicting", groups: [...byMonth.values()] };
  }
  const precise = candidates.find((candidate) => candidate.value.month !== undefined) ?? candidates[0]!;
  const ordered = [precise, ...candidates.filter((candidate) => candidate !== precise)];
  return { status: "value", value: precise.value, evidence: dedupeEvidence(ordered.map((candidate) => candidateEvidence(context, candidate))) };
}

export interface RegistrationExtraction {
  readonly decision: KindDecision;
  readonly yearsDiffer?: { readonly years: readonly [number, number]; readonly evidence: readonly ListingEvidence[] };
}

export function extractRegistration(context: TextContext, reference: ReferenceMonth): RegistrationExtraction {
  const { folded } = context;
  const byKind: Record<RegistrationKind, Candidate<RegistrationValue>[]> = { first_registration: [], year: [], model_year: [] };
  for (const match of folded.matchAll(DATEISH)) {
    const start = match.index;
    const end = start + match[0].length;
    const prefix = clausePrefix(context, start, 70);
    let kind: RegistrationKind | undefined;
    let labelStart: number | undefined;
    const firstRegistration = FIRST_REGISTRATION.exec(prefix.text);
    const modelYear = firstRegistration ? null : MODEL_YEAR.exec(prefix.text);
    const yearLabel = firstRegistration || modelYear ? null : YEAR_LABEL.exec(prefix.text);
    if (firstRegistration) { kind = "first_registration"; labelStart = prefix.start + firstRegistration.index; }
    else if (modelYear) { kind = "model_year"; labelStart = prefix.start + modelYear.index; }
    else if (yearLabel || context.admit === undefined || start < context.firstLineEnd) {
      kind = "year";
      if (yearLabel && !/^(?:de|d'|aus|von|from|du)/u.test(yearLabel[0].trim())) labelStart = prefix.start + yearLabel.index;
      if (lastMatch(prefix.text, EXCLUSION)) continue;
    }
    if (kind === undefined) continue;
    if (UNIT_AFTER.test(folded.slice(end, end + 8))) continue;
    if (/[€$£#°]|n°|ref\.?\s*$/u.test(folded.slice(Math.max(0, start - 4), start))) continue;
    const parsed = parseDate(match[0], context.language);
    if (parsed === undefined) continue;
    const latest = kind === "year" ? reference.year : reference.year + 1;
    if (parsed.year < 1950 || parsed.year > latest) continue;
    const value: RegistrationValue = Object.freeze({ ...parsed, kind });
    byKind[kind].push({ value, key: `${parsed.year}`, start, end, ...(labelStart === undefined ? {} : { labelStart }) });
  }
  const first = decideKind(context, admitted(context, "registration", byKind.first_registration));
  const year = decideKind(context, admitted(context, "registration", byKind.year));
  const model = decideKind(context, admitted(context, "registration", byKind.model_year));
  const decision = first.status !== "none" ? first : year.status !== "none" ? year : model;
  if (decision.status !== "value") return { decision };
  const other = [year, model].find((item) => item !== decision && item.status === "value" && Math.abs(item.value.year - decision.value.year) >= 2);
  if (other?.status === "value") {
    return {
      decision,
      yearsDiffer: { years: [decision.value.year, other.value.year], evidence: [decision.evidence[0], other.evidence[0]] },
    };
  }
  return { decision };
}
