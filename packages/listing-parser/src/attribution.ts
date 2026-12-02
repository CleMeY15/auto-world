import { clauseAt, type TextContext } from "./text.js";
import type { ListingEvidence, ListingFieldName, SuggestionReason } from "./types.js";

export interface CandidateSpan {
  readonly start: number;
  readonly end: number;
}

const RETAINED = /(?<![\p{L}])(?:nicht\s+(?:zum verkauf|zu verkaufen)|(?:wird|werden)\s+nicht\s+verkauft|bleibt\s+(?:bei\s+(?:mir|uns)|im familienbesitz)|not for sale|not (?:being )?sold|(?:will )?stay(?:s)? in (?:my|our) garage|(?:^|\s)keeping|(?:pas|non|plus|jamais)\s+à vendre|ne\s+(?:sera|seront|est|sont)\s+(?:pas|jamais|plus)\s+vendue?s?|reste dans la famille|ne fait pas partie de la vente|hors vente)(?![\p{L}])/u;
const KEEPING = /^(?:(?:je|nous)\s+(?:garde|gardons|conserve|conservons)|ich behalte|(?:i'm|we're|i am|we are) keeping)\b/u;
const SEVERAL = /\b(?:(?:deux|trois|plusieurs|mes) (?:voitures|véhicules|autos)|(?:zwei|drei|mehrere) (?:wagen|fahrzeuge|autos)|(?:two|three|several|both) (?:cars|vehicles)|(?:mon|ma) (?:autre|ancien(?:ne)?|précédent(?:e)?) (?:voiture|véhicule|auto)|(?:my|our) (?:other|previous|old) (?:car|vehicle))\b/u;
const OTHER_SUBJECT = /^(?:(?:la|le) (?:premi[eè]re?|second[e]?|deuxi[eè]me|rouge|bleue?)|der (?:erste|zweite|rote|blaue)|die (?:erste|zweite)|the (?:first|second|red|blue|other) (?:one|car))\b/u;
const EXPLICIT_SALE = /^(?:(?:je\s+)?vends\s+(?:ma|mon)|(?:ich\s+)?verkaufe\s+(?:meinen?|meine)|(?:i(?:'m| am)\s+)?selling\s+(?:my|our))\s+/u;
const PROSE_TITLE = /[.!?;]\s+\S|\b(?:vends|verkaufe|selling|laisse|reste|bleibt|stays?|keeping|available|disponible|besichtigung|garde|behalte)\b|[<>“”„«»"]/u;
const GAP = /^[\s:=–-]*(?:["«„“]\s*)?$/u;
const NUMERIC_GAP = /^[\s:=–-]*(?:(?:le|en|im|am|on|env\.?|environ|ca\.?|approx\.?)\s+)?(?:["«„“]\s*)?$/u;
const LABELS: Readonly<Record<ListingFieldName, RegExp>> = {
  make: /^(?:marque|marke|make|brand)(?![\p{L}])/u,
  model: /^(?:modèle|modele|modell|model)(?![\p{L}])/u,
  registration: /^(?:date of first registration|date d'immatriculation|premi[eè]re immatriculation|mise en circulation|mise en service|1(?:ère|ere|re|er)\s*(?:immat(?:riculation)?|mec)\.?|first registered|first registration|registration date|immatricul[ée]e?|erstzulassung|erstzul\.?|zugelassen|inverkehrsetzung|mec|ez|immatriculation|registration|ann[eé]e(?:[- ]mod[èe]le)?|millésime|baujahr|bj\.?|modelljahr|model year|year)(?![\p{L}])/u,
  mileage: /^(?:kilom[eé]trage(?: garanti)?|km au compteur|(?:le )?compteur(?: affiche)?|kilometerstand|km-stand|laufleistung(?: laut tacho)?|mileage|odometer|kms?)(?![\p{L}])/u,
  price: /^(?:prix(?: de vente| choc| comptant)?|tarif|verkaufspreis|kaufpreis|festpreis|fahrzeugpreis|preis|asking price|asking|sale price|price)(?![\p{L}])/u,
  fuel: /^(?:énergie|energie|carburant|motorisation|moteur|kraftstoffart|kraftstoff|antrieb|motor|fuel type|fuel|engine)(?![\p{L}])/u,
  gearbox: /^(?:boîte(?: de vitesses)?|boite(?: de vitesses)?|bv|transmission|getriebe|schaltung|gearbox)(?![\p{L}])/u,
  power: /^(?:puissance(?: moteur)?|leistung|motorleistung|engine power|power|moteur|motor)(?![\p{L}])/u,
  body: /^(?:carrosserie|catégorie|type de véhicule|karosserieform|karosserie|fahrzeugtyp|body type|body|bodystyle)(?![\p{L}])/u,
  country: /^(?:pays|localisation|visible|située?|standort|fahrzeugstandort|land|location|located|country|steht in)(?![\p{L}])/u,
  postalCode: /^(?:code postal|cp|localisation|standort|fahrzeugstandort|plz|npa|postcode|postal code|zip)(?![\p{L}])/u,
};
const LOCATION_GAP = /^[\s:=-]*(?:(?:en|à|in|au|at)\s+)?(?:[\p{L}-]+(?:\s+[\p{L}-]+){0,3},?\s+)?$/u;
const LEADING_MARKS = /^[\s\p{S}•*>#_-]*/u;
const GEARBOX_VALUE_LABEL = /^(?:(?:automatic|manual) (?:gearbox|transmission)|automatikgetriebe|schaltgetriebe)(?![\p{L}])/u;
const TITLE_PRICE_TRAIL = /^[\s*]*(?:(?:ttc|vb|ono|ovno|négociable|ferme|festpreis)\s*)?\**$/u;
const SENTENCE = /(?:[^.!?;\n]|[.!?](?=\S))+(?:[.!?;\n]|$)/gu;

export function attribution(context: TextContext, identity: {
  readonly severalVehicles: boolean;
  readonly makes: readonly CandidateSpan[];
  readonly models: readonly CandidateSpan[];
}) {
  const { folded, firstLineEnd } = context;
  const firstLine = folded.slice(0, firstLineEnd).trim();
  const titleStart = folded.slice(0, firstLineEnd).match(LEADING_MARKS)![0].length;
  const startsWithMake = identity.makes.some((make) => make.start === titleStart);
  const titleLike = startsWithMake || /^\p{Lu}[\p{L}\p{N}-]+\s+\p{Lu}[\p{L}\p{N}-]+\s+(?:19|20)\d{2}\b/u.test(context.text.slice(titleStart, firstLineEnd));
  const titleEnd = titleLike && firstLine.length <= 100 && !PROSE_TITLE.test(firstLine)
    && folded.slice(firstLineEnd).trim() !== "" ? firstLineEnd : 0;
  const sentences = [...folded.matchAll(SENTENCE)];
  const retained = sentences.filter((sentence) => RETAINED.test(sentence[0]) || KEEPING.test(sentence[0].trim()));
  const otherSubjects = sentences.filter((sentence) => OTHER_SUBJECT.test(sentence[0].trim()));
  const several = identity.severalVehicles || SEVERAL.test(folded) || otherSubjects.length > 0;
  const contains = (part: RegExpMatchArray, start: number) => start >= part.index! && start < part.index! + part[0].length;

  function reason(field: ListingFieldName, start: number): SuggestionReason {
    if (retained.some((part) => contains(part, start))) return "possibly_not_sold";
    if (several) return "several_vehicles";
    return field === "price" ? "unlabeled_amount" : "unlabeled_value";
  }

  function labelStart(field: ListingFieldName, start: number): number | undefined {
    const clause = clauseAt(context.clauses, start);
    // A location may continue after a city followed by a comma.
    const lineStart = folded.lastIndexOf("\n", start - 1) + 1;
    const previousClause = field === "country" && folded[clause.start - 1] === "," ? clauseAt(context.clauses, clause.start - 2) : clause;
    const from = Math.max(lineStart, previousClause.start);
    const prefix = folded.slice(from, start);
    const offset = prefix.match(LEADING_MARKS)![0].length;
    const label = LABELS[field].exec(prefix.slice(offset));
    if (!label) return undefined;
    const gap = prefix.slice(offset + label[0].length);
    const gapPattern = field === "country" ? LOCATION_GAP : field === "make" || field === "model" ? GAP : NUMERIC_GAP;
    return gapPattern.test(gap) ? from + offset : undefined;
  }

  function admit(field: ListingFieldName, span: CandidateSpan): false | { readonly labelStart?: number } {
    if (reason(field, span.start) === "possibly_not_sold" || several) return false;
    const label = labelStart(field, span.start);
    if (label !== undefined) return { labelStart: label };
    const clause = clauseAt(context.clauses, span.start);
    if (field === "gearbox" && LEADING_MARKS.exec(folded.slice(clause.start, span.start))?.[0].length === span.start - clause.start
      && GEARBOX_VALUE_LABEL.test(folded.slice(span.start, span.end))) return {};
    if (span.end <= titleEnd) {
      if (field !== "price") return {};
      // A title amount must finish its segment. A cost described before or after
      // the amount remains a suggestion, even on a short separate line.
      const prefix = folded.slice(clause.start, span.start);
      const followsModel = startsWithMake && identity.models.some((model) => model.start >= clause.start
        && model.end < span.start && GAP.test(folded.slice(model.end, span.start)));
      if ((GAP.test(prefix.replace(LEADING_MARKS, "")) || followsModel)
        && TITLE_PRICE_TRAIL.test(folded.slice(span.end, clause.end))) return {};
    }
    if (field !== "make" && field !== "model") return false;
    const subject = field === "make" ? span : identity.makes.find((make) =>
      make.end < span.start && span.start - make.end <= 8 && /^\s+$/u.test(folded.slice(make.end, span.start)));
    if (!subject) return false;
    const sentence = sentences.find((part) => contains(part, subject.start));
    if (!sentence) return false;
    const prefix = folded.slice(sentence.index, subject.start);
    return EXPLICIT_SALE.exec(prefix.trimStart())?.[0] === prefix.trimStart()
      ? { labelStart: sentence.index! + prefix.length - prefix.trimStart().length } : false;
  }

  return { admit, reason: (field: ListingFieldName, evidence: ListingEvidence) => reason(field, evidence.start) };
}
