import { admitted, decideAll, type Candidate, type Decision } from "./candidates.js";
import { clauseAt, clausePrefix, clauseSuffix, lastMatch, type TextContext } from "./text.js";
import type { BodyType, FuelType, Gearbox, ListingLanguage } from "./types.js";

interface KeywordRule<T> {
  readonly value: T;
  readonly pattern: RegExp;
  /** The bare word is too generic: accept it only after a field label or alone on its line. */
  readonly requiresLabel?: boolean;
  /** With requiresLabel: also accept the bare word in the listing title (first line). */
  readonly allowInTitle?: boolean;
  readonly languages?: readonly ListingLanguage[];
  readonly excludeBefore?: RegExp;
  readonly excludeAfter?: RegExp;
}

const NEGATION = /(?<![\p{L}])(pas|non|ni|kein|keine|keinen|nicht|not|no|never|jamais|plutôt qu'une?|qu'une?|que les|als ein|als|than an?|than|instead of|statt|anstatt|contrairement|comme les|unlike|vs|versus|ou)\s*(?:de |d'|en |un |une |le |la |les |du |des |the |a |an |der |die |das |einen? )?$/u;

const w = (source: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`, "gu");

// Only unambiguous specification terms can corroborate an unlabelled
// "manual". In particular a generic "electric" or "coupe" list item is insufficient.
const FUEL_TERM = "diesel|petrol|gasoline|hybrid|electric";
const BODY_TERM = "estate|station wagon|hatchback|sedan|saloon|suv|minivan|pickup|convertible";
const ATTRIBUTE = `(?:(?:${FUEL_TERM})(?: +(?:${BODY_TERM}))?|${BODY_TERM})`;
const STARTS_ATTRIBUTE = new RegExp(`^ +${ATTRIBUTE}\\b`, "u");
const COMPONENT = "(?:pumps?|caps?|release|tailgate|buttons?|(?:parking +)?brake|handbrake|heater|windows?|mirrors?|seats?|sunroof|steering|choke|mode|assist|fensterheber|spiegel|sitze|heckklappe)";
const ATTRIBUTE_NOUN = new RegExp(`^${ATTRIBUTE} +(?:${COMPONENT}|models +are +rare)\\b`, "u");
const MANUAL_MODIFIER = new RegExp(`\\bmanual(?: +(?:${FUEL_TERM}))? +$`, "u");
const LIST_SEPARATOR = /,\s+|\s+[-–—]\s+/u;

function reliableListAttribute(item: string, language: ListingLanguage): boolean {
  const word = item.replace(/[.!?]$/u, "");
  return LIST_ATTRIBUTES.some((rule) => (!rule.languages || rule.languages.includes(language))
    && rule.pattern.exec(word)?.[0] === word);
}

function manualInList(context: TextContext, start: number): boolean {
  const sentence = clauseAt(context.sentences, start);
  // Bound rescans on long free-text sentences with repeated generic keywords.
  if (sentence.end - sentence.start > 200) return false;
  const items = context.folded.slice(sentence.start, sentence.end).trim().split(LIST_SEPARATOR);
  return items.length > 1 && items.some((item) => reliableListAttribute(item, context.language))
    && items.every((item) => reliableListAttribute(item, context.language) || /^(?:(?:manual|manuelle|manuell|mécanique)[.!?]?|[\d ,.]+\s*(?:km|miles?))$/u.test(item));
}

function acceptBareKeyword<T>(context: TextContext, match: RegExpExecArray, rule: KeywordRule<T>): boolean {
  const start = match.index;
  const end = start + match[0].length;
  const lineStart = context.folded.lastIndexOf("\n", start - 1) + 1;
  const lineEnd = context.folded.indexOf("\n", end);
  const line = context.folded.slice(lineStart, lineEnd < 0 ? undefined : lineEnd);
  if (line.replace(/[\s.:;,!*•-]+/gu, " ").trim() === match[0]) return true;
  if (rule.allowInTitle && start < context.firstLineEnd) return true;
  if (match[0] === "manual" && STARTS_ATTRIBUTE.test(clauseSuffix(context, end))) return true;
  return rule.value === "manual" && manualInList(context, start);
}

function extractKeywords<T extends string>(context: TextContext, rules: readonly KeywordRule<T>[], label: RegExp): Candidate<T>[] {
  const candidates: Candidate<T>[] = [];
  for (const rule of rules) {
    for (const match of context.folded.matchAll(rule.pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      const prefix = clausePrefix(context, start, 40);
      if (NEGATION.test(prefix.text)) continue;
      if (rule.excludeBefore && rule.excludeBefore.test(prefix.text)) continue;
      if (rule.excludeAfter && rule.excludeAfter.test(clauseSuffix(context, end, 30))) continue;
      const labelMatch = lastMatch(prefix.text, label);
      if (rule.languages && !rule.languages.includes(context.language) && !labelMatch) continue;
      if (match[0] === "manual") {
        if (start >= context.firstLineEnd && ATTRIBUTE_NOUN.test(clauseSuffix(context, end, 80).trimStart())) continue;
      } else {
        const modifier = MANUAL_MODIFIER.exec(prefix.text);
        if (modifier) {
          // Negation and documentation qualifiers scope over the whole phrase.
          const beforeManual = prefix.text.slice(0, modifier.index);
          if (NEGATION.test(beforeManual) || MANUAL_EXCLUSIONS.excludeBefore.test(beforeManual)) continue;
          if (start >= context.firstLineEnd && ATTRIBUTE_NOUN.test(match[0] + clauseSuffix(context, end, 80))) continue;
        }
      }
      if (rule.requiresLabel && !labelMatch && !acceptBareKeyword(context, match, rule)) continue;
      candidates.push({
        value: rule.value,
        key: rule.value,
        start,
        end,
        ...(labelMatch ? { labelStart: prefix.start + labelMatch.index } : {}),
      });
    }
  }
  return candidates.sort((a, b) => a.start - b.start);
}

/** Collapses compatible mentions before deciding, e.g. "hybride essence" is a hybrid. */
function absorb<T extends string>(candidates: Candidate<T>[], rules: readonly (readonly [T, readonly T[]])[]): Candidate<T>[] {
  const present = new Set(candidates.map((candidate) => candidate.value));
  let result = candidates;
  for (const [dominant, absorbed] of rules) {
    if (!present.has(dominant)) continue;
    result = result.filter((candidate) => !absorbed.includes(candidate.value));
  }
  return result;
}

const FUEL_LABEL = /(?<![\p{L}])(énergie|energie|carburant|motorisation|moteur|kraftstoff|kraftstoffart|antrieb|motor|fuel|fuel type|engine|type)(?![\p{L}])/gu;
const FUEL_RULES: readonly KeywordRule<FuelType>[] = [
  { value: "plug_in_hybrid", pattern: w("hybride rechargeable|plug-in-hybrid|plug-in hybrid|plug-in|phev|hybride plug-in") },
  { value: "hybrid", pattern: w("hybride|hybrid|vollhybrid|mild[- ]hybrid|full hybrid|hybride léger|hybride non rechargeable|mhev|hev"), excludeAfter: /^\s*(rechargeable|plug)/u },
  { value: "electric", pattern: w("100 ?% électrique|100 ?% electrique|tout électrique|tout-électrique|voiture électrique|véhicule électrique|vehicule electrique|citadine électrique|suv électrique|elektroauto|elektrofahrzeug|elektro[- ]?motor(?:en)?|elektro|vollelektrisch|electric car|electric vehicle|fully electric|all-electric|ev|bev"), excludeAfter: /^-/u },
  {
    value: "electric",
    pattern: w("électrique|electrique|elektrisch|electric"),
    requiresLabel: true,
    allowInTitle: true,
    excludeBefore: /(vitres?|rétroviseurs?|retroviseurs?|sièges?|sieges?|hayon|toit|frein à main|fenêtres|lève-vitres|fensterheber|spiegel|sitze|heckklappe|réglage|chauffage|direction)\s*$/u,
    excludeAfter: /^\s*(windows?|mirrors?|seats?|tailgate|sunroof|handbrake|parking|fensterheber|spiegel|sitze|heckklappe|assist|steering)/u,
  },
  { value: "diesel", pattern: w("diesel[- ]?motor(?:en)?|diesel|gazole|gasoil") },
  { value: "petrol", pattern: w("essence|sans plomb|sp95|sp98|benzin[- ]?motor(?:en)?|benzin|benziner|petrol|gasoline") },
  { value: "lpg", pattern: w("gpl|lpg|autogas|autogaz") },
  { value: "cng", pattern: w("gnv|cng|erdgas") },
  { value: "ethanol", pattern: w("e85|flexfuel|flex-fuel|superéthanol|bioéthanol") },
  { value: "hydrogen", pattern: w("hydrogène|hydrogene|wasserstoff|hydrogen|fcev") },
];

export function extractFuel(context: TextContext): Decision<FuelType> {
  const candidates = absorb(admitted(context, "fuel", extractKeywords(context, FUEL_RULES, FUEL_LABEL)), [
    ["plug_in_hybrid", ["hybrid", "petrol", "diesel", "electric"]],
    ["hybrid", ["petrol", "diesel", "electric"]],
    ["lpg", ["petrol"]],
    ["cng", ["petrol"]],
    ["ethanol", ["petrol"]],
  ]);
  return decideAll(context, candidates);
}

const GEARBOX_LABEL = /(?<![\p{L}])(boîte|boite|bv|transmission|getriebe|schaltung|gearbox|gear|vitesses)(?![\p{L}])/gu;
const MANUAL_EXCLUSIONS = {
  excludeBefore: /(?:clim(?:atisation)?|climat|(?:owner|operator|driver)'?s|instruction|workshop|repair|service|user|handbuch|livret|carnet|état|etat)\s*$/u,
  excludeAfter: /^\s*(?:d'|de |del usuario|du |book|handbook|utilisateur|air|climate|climatisation|(?:electric +windows?|diesel +heater|windows?|mirrors?|seats?|sunroof|steering|choke|heater)\b)/u,
};
const GEARBOX_RULES: readonly KeywordRule<Gearbox>[] = [
  { value: "automatic", pattern: w("boîte auto(?:matique)?|boite auto(?:matique)?|bva\\d*|transmission automatique|double embrayage|automatikgetriebe|doppelkupplung(?:sgetriebe)?|automatic transmission|automatic gearbox|auto gearbox|dual-clutch|cvt") },
  {
    value: "automatic",
    pattern: w("automatique|automatic"),
    requiresLabel: true,
    allowInTitle: true,
    excludeBefore: /(clim(?:atisation)?|climat|feux|phares|essuie-glaces?|allumage|régulation|klima|licht|scheinwerfer|climate|air con|wipers|lights|headlights|dimming|high beam)\s*$/u,
    excludeAfter: /^\s*(d'|de |des |headlights|lights|lighting|wipers|climate|air|dimming|tailgate|parking|high beam|hold|start)/u,
  },
  // "Auto" alone means "car" in German and colloquial French: only after a gearbox label.
  { value: "automatic", pattern: w("auto"), requiresLabel: true, excludeAfter: /^\s*(d'|de |des |-|mobil)/u },
  { value: "automatic", pattern: w("automatik"), excludeBefore: /(-|klima|licht|start-stopp?-?|stopp?-?)\s*$/u },
  { value: "manual", pattern: w("\\d-gang[- ]schaltung|\\d-gang[- ]schaltgetriebe|boîte manuelle|boite manuelle|bvm\\d*|boîte mécanique|boite mecanique|transmission manuelle|schaltgetriebe|handschaltung|handschalter|manual transmission|manual gearbox|stick shift") },
  {
    value: "manual",
    pattern: w("\\d+[- ]speed manual"),
    ...MANUAL_EXCLUSIONS,
  },
  {
    value: "manual",
    pattern: w("manuelle|mécanique|manuell|(?<!\\d[- ]speed )manual"),
    requiresLabel: true,
    allowInTitle: true,
    ...MANUAL_EXCLUSIONS,
  },
];

export function extractGearbox(context: TextContext): Decision<Gearbox> {
  return decideAll(context, admitted(context, "gearbox", extractKeywords(context, GEARBOX_RULES, GEARBOX_LABEL)));
}

const BODY_LABEL = /(?<![\p{L}])(carrosserie|catégorie|type de véhicule|karosserie|karosserieform|fahrzeugtyp|body|body type|bodystyle|style)(?![\p{L}])/gu;
const BODY_RULES: readonly KeywordRule<BodyType>[] = [
  { value: "suv", pattern: w("suv(?:[- ]coupé)?|crossover|geländewagen") },
  { value: "hatchback", pattern: w("berline compacte|compacte|kompaktwagen|kompaktklasse|hatchback|schrägheck") },
  { value: "city_car", pattern: w("citadine|kleinwagen|city car|supermini") },
  { value: "sedan", pattern: w("berline|limousine|saloon|sedan|stufenheck"), excludeAfter: /^\s*compacte/u },
  { value: "wagon", pattern: w("break"), languages: ["fr"] },
  { value: "wagon", pattern: w("kombi|estate|station wagon") },
  { value: "coupe", pattern: w("coupé|coupe"), requiresLabel: true },
  { value: "convertible", pattern: w("cabriolet|cabrio|décapotable|roadster|convertible"), excludeAfter: /^\s+(?:ou|or)\s/u },
  { value: "mpv", pattern: w("monospace|minivan|mpv|großraumlimousine|grossraumlimousine|people carrier") },
  { value: "van", pattern: w("utilitaire|fourgon|fourgonnette|kastenwagen|transporter|panel van") },
  { value: "pickup", pattern: w("pick-up|pickup|pritschenwagen") },
];

const LIST_ATTRIBUTES = [...FUEL_RULES, ...BODY_RULES].filter((rule) => !rule.requiresLabel)
  .map((rule) => ({ languages: rule.languages, pattern: new RegExp(rule.pattern.source, "u") }));

export function extractBody(context: TextContext): Decision<BodyType> {
  const candidates = admitted(context, "body", extractKeywords(context, BODY_RULES, BODY_LABEL))
    .filter((candidate) => !(candidate.value === "sedan" && /limousine/u.test(context.folded.slice(candidate.start, candidate.end)) && context.language !== "de"
      && !/karosserie(?:form)?/u.test(clausePrefix(context, candidate.start, 40).text)));
  return decideAll(context, candidates);
}
