import { admitted, decideAll, type Candidate, type Decision } from "./candidates.js";
import { clausePrefix, lastMatch, type TextContext } from "./text.js";
import type { CountryCode } from "./types.js";

const COUNTRY_NAMES: readonly (readonly [CountryCode, string])[] = [
  ["FR", "france|frankreich"],
  ["DE", "allemagne|deutschland|germany"],
  ["CH", "suisse|schweiz|switzerland"],
  ["BE", "belgique|belgien|belgium"],
  ["LU", "luxembourg|luxemburg"],
  ["AT", "autriche|österreich|oesterreich|austria"],
  ["IT", "italie|italien|italy"],
  ["ES", "espagne|spanien|spain"],
  ["NL", "pays-bas|niederlande|netherlands|holland"],
  ["GB", "royaume-uni|grande-bretagne|angleterre|großbritannien|grossbritannien|vereinigtes königreich|united kingdom|england|uk"],
  ["KR", "corée du sud|corée|coree|südkorea|korea|south korea"],
  ["US", "états-unis|etats-unis|usa|vereinigte staaten|united states"],
];
const COUNTRY = new RegExp(`(?<![\\p{L}])(${COUNTRY_NAMES.map(([, names]) => names).join("|")})(?![\\p{L}])`, "gu");
const CODE_BY_NAME = new Map<string, CountryCode>(COUNTRY_NAMES.flatMap(([code, names]) => names.split("|").map((name) => [name, code] as const)));

const LOCATION_LABEL = /(?<![\p{L}])(for sale in|à vendre à|a vendre a|zu verkaufen in|localisation|lieu|ville|situé[e]?|située|visible|basé[e]?|disponible|pays|région|region|adresse|code postal|cp|standort|ort|land|fahrzeugstandort|besichtigung|abholung|steht in|location|located|based|address|country|postal code|postcode|zip|collection|viewing|plz|npa)(?![\p{L}])/gu;
const ORIGIN = /(?<![\p{L}])(import|importée?|importé|importation|provenance|origine|en provenance|venant|venue|importiert|reimport|re-import|eu-fahrzeug|aus|from|imported|origin|ex-|nach|vers|to|pour|für|for|livraison|delivery|lieferung|export|exportation|lhd|rhd|immatriculée|immatriculé|zugelassen|registered|plaques?|papiers?|titre|kennzeichen)(?![\p{L}])/gu;
const POSTAL = /(?<![\p{L}\p{N}-])(?:(f|d|ch|a|b|l)-)?(\d{4,5})(?![\p{N}])(?!\s?(?:km|€|eur|chf|ch|kw|cv|ps|cc|mi))/gu;
const IMPORT_MENTION = /(?<![\p{L}])(importée?|importé|importation|import|importiert|reimport|re-import|eu-import|imported|import vehicle)(?![\p{L}])/u;

/** Country names often follow a city after a comma ("Située à Metz, France"): look back on the whole line. */
function linePrefix(context: TextContext, offset: number, limit: number): { readonly text: string; readonly start: number } {
  const lineStart = context.folded.lastIndexOf("\n", offset - 1) + 1;
  const start = Math.max(lineStart, offset - limit);
  return { text: context.folded.slice(start, offset), start };
}

export function mentionsImport(context: TextContext): boolean {
  return IMPORT_MENTION.test(context.folded);
}

export function extractCountry(context: TextContext): Decision<CountryCode> {
  const candidates: Candidate<CountryCode>[] = [];
  for (const match of context.folded.matchAll(COUNTRY)) {
    const start = match.index;
    const end = start + match[0].length;
    const prefix = linePrefix(context, start, 60);
    const label = lastMatch(prefix.text, LOCATION_LABEL);
    const origin = lastMatch(prefix.text, ORIGIN);
    if (origin && (!label || origin.end > label.index)) continue;
    const code = CODE_BY_NAME.get(match[1]!)!;
    candidates.push({ value: code, key: code, start, end, ...(label ? { labelStart: prefix.start + label.index } : {}) });
  }
  return decideAll(context, admitted(context, "country", candidates));
}

const PREFIX_COUNTRY: Readonly<Record<string, CountryCode>> = { f: "FR", d: "DE", ch: "CH", a: "AT", b: "BE", l: "LU" };

export function extractPostalCode(context: TextContext): { readonly decision: Decision<string>; readonly countryHint?: CountryCode } {
  const candidates: Candidate<string>[] = [];
  const hints = new Map<number, CountryCode>();
  for (const match of context.folded.matchAll(POSTAL)) {
    const start = match.index;
    const end = start + match[0].length;
    const countryPrefix = match[1];
    const digits = match[2]!;
    const prefix = clausePrefix(context, start, 50);
    const label = lastMatch(prefix.text, LOCATION_LABEL);
    if (!label && countryPrefix === undefined) continue;
    if (digits.length === 4 && countryPrefix === undefined && !(label && /^[\s:]*$/u.test(prefix.text.slice(label.end)))) continue;
    if (/^(?:19|20)\d{2}$/u.test(digits) && countryPrefix === undefined) continue;
    const origin = lastMatch(prefix.text, ORIGIN);
    if (origin && (!label || origin.end > label.index)) continue;
    const country = countryPrefix === undefined ? undefined : PREFIX_COUNTRY[countryPrefix];
    if (country !== undefined) hints.set(start, country);
    candidates.push({ value: digits, key: digits, start, end, ...(label ? { labelStart: prefix.start + label.index } : {}) });
  }
  const accepted = admitted(context, "postalCode", candidates);
  const decision = decideAll(context, accepted);
  const hint = accepted.length === 1 ? hints.get(accepted[0]!.start) : undefined;
  return decision.status === "value" && hint !== undefined ? { decision, countryHint: hint } : { decision };
}
