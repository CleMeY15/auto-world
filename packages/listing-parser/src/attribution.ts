import { priceScope } from "./extract-price.js";
import { clauseAt, type Clause, type TextContext } from "./text.js";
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
const SCOPE = /(?<![\p{L}])(?:seule?s?|uniquement|only|just|nur|(?:pour (?:les|le|la)|für (?:die|den|das)|for the)\s+\p{L}+|inconnu\p{L}*|unknown|unbekannt|fehlen\p{L}*|missing|depuis|since|seit|selon|laut(?! tacho\b)|according to|une fois|once|nach (?:dem )?umbau|apr[eè]s conversion|currently|actuellement|derzeit|aktuell|gegenwärtig|destination|ziel|donneuse|donneur|donor|spender\p{L}*|austausch\p{L}*|remplacement|replacement|optional\p{L}*|courtoisie|leihwagen|loaner|ancien(?:ne)?s?|früher\p{L}*|previous|former|for scale|à titre d'illustration|sans véhicule|ohne fahrzeug|without the car|this listing is for)(?![\p{L}])/u;
const OTHER_BLOCK = /(?<![\p{L}])(?:accessoires?|zubehör|accessor(?:y|ies)|courtoisie|leihwagen|loaner|austausch\p{L}*|donneur|donor|spender\p{L}*|muster(?:papier|daten)|optionale?s?)(?![\p{L}])/u;
const TITLE_DISCLAIMER = /sans véhicule|ohne fahrzeug|without the car|for scale|à titre d'illustration|so hieß (?:mein|unser) früher\p{L}* (?:wagen|auto|fahrzeug)|(?:c'était|nom de|modèle de) (?:mon|ma|notre) ancien(?:ne)? (?:véhicule|voiture|auto)|(?:that was|shown from) (?:my|our) (?:old|previous|former) (?:car|vehicle)|(?:this listing is for|je (?:cède|vends) uniquement|zum verkauf steht nur)\s+(?:(?:a|an|the|un|une|les|der|die|das)\s+)?(?:handmade\s+)?(?:trailers?|remorque|jantes?|wheels?|roof (?:rack|bars?)|anhänger|felgen|dachbox)\b/u;
const CONVERSION = /(?<![\p{L}])(?:une fois|once|nach (?:dem )?umbau|apr[eè]s conversion)(?![\p{L}])/gu;
const CURRENT = /^(?:currently|actuellement|derzeit|aktuell|gegenwärtig)\s*[:=–-]?\s*$/u;

const SEPARATE_ITEM = /vendue?s? à part|verkauf\p{L}* separat|separat\s+verkauft|sold separately/u;
// A sale statement can introduce any item. Omit the inherited display heading
// when the relationship is uncertain, without changing price attribution.
const SALE_STATEMENT = /(?<![\p{L}])(?:vendue?s?|sold|verkauft)(?![\p{L}])/u;
const VEHICLE_HEADER = /^(?:caract[ée]ristiques(?: du v[ée]hicule)?|fiche technique|fiche du v[ée]hicule|informations(?: du v[ée]hicule)?|d[ée]tails(?: du v[ée]hicule)?|[ée]quipements?|technische daten|fahrzeugdaten|details|ausstattung|specs|specifications|vehicle (?:details|specifications))\s*:$/u;

interface RestrictedLine extends Clause {
  readonly heading?: Clause;
}

function listingBlocks(folded: string, titleEnd: number) {
  const headedLines: RestrictedLine[] = [];
  let hasDisplayBody = false;
  let originalHeading: Clause | undefined;
  const result: RestrictedLine[] = [];
  let heading: Clause | undefined;
  let hasLabeledBody = false;
  let previousOtherBlock = false;
  let previousRestricted = false;
  let start = 0;
  for (const raw of folded.split("\n")) {
    const end = start + raw.length;
    const line = raw.replace(LEADING_MARKS, "").trimEnd();
    const labeled = Object.values(LABELS).some((label) => label.test(line));
    if (line === "") {
      // A blank between a heading and its first field is common Markdown spacing.
      if (hasLabeledBody) {
        heading = undefined;
      }
      if (hasDisplayBody) originalHeading = undefined;
    } else if (line.endsWith(":")) {
      hasDisplayBody = false;
      hasLabeledBody = false;
      const vehicleTitle = end === titleEnd && !SCOPE.test(line) && !OTHER_BLOCK.test(line) && !SEPARATE_ITEM.test(line);
      originalHeading = { start, end };
      heading = vehicleTitle || VEHICLE_HEADER.test(line) ? undefined : originalHeading;
    } else if (heading) {
      result.push({ start, end, heading });
    } else if (labeled && (previousRestricted || previousOtherBlock)) {
      result.push({ start, end });
    }
    // A bare scope marker starts a new subject. Immediately below an explicit
    // restricted heading it can instead qualify that heading's first field.
    if (!labeled && !line.endsWith(":") && (hasDisplayBody || !heading)
      && (SCOPE.test(line) || OTHER_BLOCK.test(line))) originalHeading = undefined;
    if (!labeled && !line.endsWith(":") && SALE_STATEMENT.test(line)) originalHeading = undefined;
    if (heading && labeled && !line.endsWith(":")) hasLabeledBody = true;
    if (originalHeading && line && !line.endsWith(":")) {
      headedLines.push({ start, end, heading: originalHeading });
      hasDisplayBody = true;
    }
    previousRestricted = !labeled && SCOPE.test(line);
    if (!labeled) previousOtherBlock = OTHER_BLOCK.test(line);
    start = end + 1;
  }
  return { restrictedLines: result, headedLines };
}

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
  const sentences = context.sentences;
  const textOf = (span: Clause) => folded.slice(span.start, span.end);
  const retained = sentences.filter((sentence) => RETAINED.test(textOf(sentence)) || KEEPING.test(textOf(sentence).trim()));
  const restricted = sentences.filter((sentence) => SCOPE.test(textOf(sentence)));
  const { restrictedLines: blocks, headedLines } = listingBlocks(folded, titleEnd);
  const priceReason = priceScope(context);
  const blockAt = (start: number) => clauseAt(blocks, start) as RestrictedLine;
  const several = identity.severalVehicles || SEVERAL.test(folded)
    || sentences.some((sentence) => OTHER_SUBJECT.test(textOf(sentence).trim()));
  const rejectsTitle = titleEnd > 0 && TITLE_DISCLAIMER.test(folded.slice(titleEnd));
  const inside = (ranges: readonly Clause[], start: number) => clauseAt(ranges, start).end > start;

  function reason(field: ListingFieldName, { start, end }: CandidateSpan): SuggestionReason {
    if (blockAt(start).heading) return "restricted_block";
    if (field === "price") {
      const qualification = priceReason(start, end);
      if (qualification) return qualification;
    }
    if (inside(restricted, start) || inside(blocks, start) || (rejectsTitle && start < titleEnd)) return "limited_scope";
    if (inside(retained, start)) return "possibly_not_sold";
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
    const qualification = reason(field, span);
    if (inside(retained, span.start) || several) return false;
    const clause = clauseAt(context.clauses, span.start);
    // A separate current-fuel clause can resolve the earlier conversion target.
    const clausePrefix = folded.slice(clause.start, span.start).trimStart();
    const currentPrefix = clausePrefix.replace(/^(?:fuel(?: type)?|carburant|énergie|kraftstoff)\s*:\s*/u, "").replace(/^but\s+/u, "");
    if (field === "fuel" && CURRENT.test(currentPrefix) && !inside(blocks, span.start)) {
      const sentence = clauseAt(sentences, span.start);
      const currentStart = span.start - clausePrefix.length;
      const previous = folded.slice(sentence.start, currentStart).replace(CONVERSION, "");
      if (!SCOPE.test(previous) && !SCOPE.test(folded.slice(span.end, sentence.end))) return { labelStart: currentStart };
    }
    if (qualification !== "unlabeled_amount" && qualification !== "unlabeled_value") return false;
    const label = labelStart(field, span.start);
    if (label !== undefined) return { labelStart: label };
    if (field === "gearbox" && LEADING_MARKS.exec(folded.slice(clause.start, span.start))?.[0].length === span.start - clause.start
      && GEARBOX_VALUE_LABEL.test(folded.slice(span.start, span.end))) return {};
    if (span.end <= titleEnd) {
      if (field !== "price") return {};
      // A title amount must finish its segment. A cost described before or after
      // the amount remains a suggestion, even on a short separate line.
      const prefix = folded.slice(clause.start, span.start);
      const followsModel = startsWithMake && identity.models.some((model) => model.start >= clause.start
        && model.end < span.start && GAP.test(folded.slice(model.end, span.start)));
      if (GAP.test(prefix.replace(LEADING_MARKS, "")) || followsModel) return {};
    }
    if (field !== "make" && field !== "model") return false;
    const subject = field === "make" ? span : identity.makes.find((make) =>
      make.end < span.start && span.start - make.end <= 8 && /^\s+$/u.test(folded.slice(make.end, span.start)));
    if (!subject) return false;
    const sentence = clauseAt(sentences, subject.start);
    const prefix = folded.slice(sentence.start, subject.start);
    return EXPLICIT_SALE.exec(prefix.trimStart())?.[0] === prefix.trimStart()
      ? { labelStart: sentence.start + prefix.length - prefix.trimStart().length } : false;
  }

  return {
    admit,
    headingAt: (start: number) => (clauseAt(headedLines, start) as RestrictedLine).heading,
    reason: (field: ListingFieldName, evidence: ListingEvidence) =>
      reason(field, { start: evidence.sentence?.valueStart ?? evidence.start, end: evidence.end }),
  };
}
