import { classifyPrefix, decide, type Candidate, type Decision } from "./candidates.js";
import { NUMBER_SOURCE, parseLocaleNumberHundredths } from "./numbers.js";
import { clausePrefix, clauseSuffix, type TextContext } from "./text.js";
import type { Currency, PriceValue } from "./types.js";

const NUMBER = new RegExp(NUMBER_SOURCE, "gu");
const SUFFIX_CURRENCY = /^(?:[.,]-{1,2})?\s?(€|euros?(?![\p{L}])|eur(?![\p{L}])|chf(?![\p{L}])|sfr\.?|fr\.|francs? suisses|£|gbp(?![\p{L}])|pounds?(?![\p{L}])|₩|krw(?![\p{L}])|won(?![\p{L}])|만\s?원|원|us\$|usd(?![\p{L}])|\$|dollars?(?![\p{L}]))/u;
const PREFIX_CURRENCY = /(€|eur|chf|sfr\.?|fr\.|£|gbp|₩|krw|us\$|usd|\$)\s?$/u;

const LABEL = /(?<![\p{L}])(prix|prix de vente|tarif|preis|verkaufspreis|kaufpreis|festpreis|price|asking price|asking|offers? over|maintenant|now|jetzt)(?![\p{L}])/gu;
const LABEL_SUFFIX = /^\s*(vb|verhandlungsbasis|à débattre|a debattre|négociable|negociable|ferme|ttc|net|ono|ovno|o\.n\.o|fix|festpreis|verhandelbar|negotiable)(?![\p{L}])/u;
const EXCLUSION = /(?<![\p{L}])(au lieu de|ancien prix|prix barré|barré|prix neuf|valeur à neuf|à neuf|cote|argus|statt|vorher|ursprünglich|neupreis|uvp|listenpreis|instead of|originally|was|new price|rrp|reduced from|baissée? de|facture|factures|frais|devis|réparations?|entretien|révision|pneus?|embrayage|courroie|distribution|batterie|options?|rechnung|kosten|reparatur|inspektion|reifen|invoice|repairs?|servic(?:e|ing)|tyres?|tires?|costs?|garantie|warranty|acompte|anzahlung|deposit|caution|remise|rabatt|discount|économisez|sparen|save|budget|mensualités?|loyer|apport|leasing|loa|lld|finanzierung|financement|finance|monthly|mtl|monatlich|par mois|pro monat|per month|assurance|versicherung|insurance|carte grise|taxe|malus|steuer|tax|zulassung|anmeldung|ct|contrôle technique|tüv|accessoires?|jantes?|roues?|zubehör|extra|felgen|(?:winter|sommer|komplett|ganzjahres)?räder|alufelgen|accessor(?:y|ies)|wheels?|rims?|paid|payée?|bezahlt|gekauft|achetée?|bought|purchased|reprise|reprises?|trade-in|part-exchange|altwagen|inzahlungnahme|\p{L}*kosten|überführung\p{L}*|attelage|anhängerkupplung|towbar|tow bar|coûté|coute|coûte|kostete|séparément|separat|separately|einzeln|en option|optional)(?![\p{L}])/gu;
const MONTHLY_SUFFIX = /^(?:[.,]-{1,2})?\s?(?:€|eur|euros?|chf|£|gbp|\$|usd)?\s*(?:ttc\s*)?(?:\/|par|pro|per|p\.|a|x)?\s*(mois|monat|month|mo|mtl|m)(?![\p{L}])/u;
const EXCLUDED_SUFFIX = /^(?:[.,]-{1,2})?\s?(?:€|eur|euros?|chf|£|gbp|\$|usd)?\s*(ht|hors taxes?|netto|net of vat|excl\.? vat|ex\.? vat|\+ ?vat|plus vat|zzgl\.? mwst|exkl\.? mwst|\+ ?mwst|ohne mwst)(?![\p{L}])/u;
const PURCHASE_SUFFIX = /^(?:[.,]-{1,2})?\s?(?:€|eur|euros?|chf|£|gbp|\$|usd)?\s*(when new|à neuf|a neuf|bei kauf|beim kauf|à l'achat|a l'achat|at purchase|neu gekauft)(?![\p{L}])/u;
const MONTHLY_PREFIX = /(mensualit|loyer|leasing|loa|lld|monthly|monatlich|rate|par mois|pro monat|per month|finanzierung|financement)/u;

const PLAUSIBLE: Readonly<Record<Currency, readonly [number, number]>> = {
  EUR: [100, 5_000_000], CHF: [100, 5_000_000], GBP: [100, 5_000_000], USD: [100, 5_000_000], KRW: [100_000, 10_000_000_000],
};

function currencyOf(symbol: string): { readonly currency: Currency; readonly ambiguous: boolean; readonly multiplier: number } {
  if (symbol === "€" || symbol.startsWith("eur")) return { currency: "EUR", ambiguous: false, multiplier: 1 };
  if (symbol === "chf" || symbol.startsWith("sfr") || symbol === "fr." || symbol.startsWith("franc")) return { currency: "CHF", ambiguous: false, multiplier: 1 };
  if (symbol === "£" || symbol === "gbp" || symbol.startsWith("pound")) return { currency: "GBP", ambiguous: false, multiplier: 1 };
  if (symbol.startsWith("만")) return { currency: "KRW", ambiguous: false, multiplier: 10_000 };
  if (symbol === "₩" || symbol === "krw" || symbol === "won" || symbol === "원") return { currency: "KRW", ambiguous: false, multiplier: 1 };
  if (symbol === "us$" || symbol === "usd") return { currency: "USD", ambiguous: false, multiplier: 1 };
  return { currency: "USD", ambiguous: true, multiplier: 1 };
}

const QUOTE = /[«»“”„‟‹›"]/gu;

/**
 * Offset of the quote mark opening the quotation that contains `start`, if any.
 * Quote marks are paired by parity on the line, since “ closes „ in German but opens in English.
 */
function openingQuote(context: TextContext, start: number): number | undefined {
  const lineStart = context.text.lastIndexOf("\n", start - 1) + 1;
  const marks = [...context.text.slice(lineStart, start).matchAll(QUOTE)];
  return marks.length % 2 === 1 ? lineStart + marks.at(-1)!.index : undefined;
}

const TRADE_SUFFIX = /^[^.!?;]*?(?<![\p{L}])(for your|pour votre|für ihren|für deinen|en reprise|trade-in|part-exchange|in zahlung)(?![\p{L}])/u;
/** Words that say the amount is what this vehicle is sold for, when no price label is present. */
const SALE_CUE = /(?<![\p{L}])(vends?|vendue?s?|vente|à vendre|a vendre|cède|cédée?s?|cede|cedee?|cédé|laissée?s?|verkaufe|verkaufen|verkauft|abzugeben|zu verkaufen|for sale|selling|sell|sold|drive away|on the road|seulement|only|nur|für nur|pour|vb|verhandlungsbasis|obo|ono|ovno)(?![\p{L}])/u;

/**
 * Precision first: a bare amount is the asking price only in the title, alone in its
 * clause, or right after a sale cue. Anything else (a towbar, a trade-in offer, transfer
 * costs, what the car cost when new) stays unknown rather than shown as the price.
 */
function attributableToSale(context: TextContext, start: number, prefix: string): boolean {
  if (start < context.firstLineEnd) return true;
  // Alone in its sentence or list item on the line: "… 6 vitesses. 13 900 €.",
  // "62 000 km – 7 990 € – boîte manuelle", "~~8 900 €~~ **7 900 €**".
  const lineStart = context.text.lastIndexOf("\n", start - 1) + 1;
  const line = context.folded.slice(lineStart, start);
  const boundaries = [...line.matchAll(/[.!?;](?=\s)|[,–—|·•]/gu)].map((match) => match.index + 1);
  const item = line.slice(Math.max(0, ...boundaries));
  if (item.replace(/[\s\p{P}\p{S}\p{N}]/gu, "") === "") return true;
  return SALE_CUE.test(prefix);
}

function insideStrikethrough(context: TextContext, start: number, end: number): boolean {
  const lineStart = context.text.lastIndexOf("\n", start - 1) + 1;
  const markers = context.text.slice(lineStart, start).split("~~").length - 1;
  if (markers % 2 === 1) return true;
  return /\u0336/u.test(context.text.slice(Math.max(0, start - 1), end + 2));
}

export interface PriceCandidate extends Candidate<PriceValue> {
  readonly currencyAmbiguous: boolean;
}

export interface PriceExtraction {
  readonly decision: Decision<PriceValue>;
  readonly monthlyOnly: boolean;
  readonly currencyAmbiguous: readonly PriceCandidate[];
}

export function extractPrice(context: TextContext): PriceExtraction {
  const { folded } = context;
  const candidates: PriceCandidate[] = [];
  const ambiguousCurrency: PriceCandidate[] = [];
  let monthly = 0;
  for (const match of folded.matchAll(NUMBER)) {
    const numberStart = match.index;
    const numberEnd = numberStart + match[0].length;
    const suffixText = folded.slice(numberEnd, numberEnd + 24);
    const suffix = SUFFIX_CURRENCY.exec(suffixText);
    const prefixWindow = folded.slice(Math.max(0, numberStart - 6), numberStart);
    const prefixCurrency = suffix ? null : PREFIX_CURRENCY.exec(prefixWindow);
    if (!suffix && !prefixCurrency) continue;
    const hundredths = parseLocaleNumberHundredths(match[0]);
    if (hundredths === undefined) continue;
    const symbol = (suffix ? suffix[1]! : prefixCurrency![1]!).replace(/\s/gu, "");
    const { currency, ambiguous, multiplier } = currencyOf(symbol);
    const start = suffix ? numberStart : numberStart - (prefixWindow.length - prefixCurrency!.index);
    const end = suffix ? numberEnd + suffix[0].length : numberEnd;
    const after = folded.slice(end, end + 30);
    const prefix = clausePrefix(context, start, 50);
    if (insideStrikethrough(context, start, end)) continue;
    if (PURCHASE_SUFFIX.test(folded.slice(numberEnd, numberEnd + 30))) continue;
    if (TRADE_SUFFIX.test(clauseSuffix(context, end, 60))) continue;
    if (EXCLUDED_SUFFIX.test(folded.slice(numberEnd, numberEnd + 30))) continue;
    if (MONTHLY_SUFFIX.test(folded.slice(numberEnd, numberEnd + 30)) || MONTHLY_PREFIX.test(prefix.text)) {
      monthly++;
      continue;
    }
    const classified = classifyPrefix(prefix, LABEL, EXCLUSION);
    if (classified.excluded) continue;
    const exponent = currency === "KRW" ? 1 : 100;
    const major = (hundredths / 100) * multiplier;
    const [minimum, maximum] = PLAUSIBLE[currency];
    if (major < minimum || major > maximum) continue;
    if (currency === "KRW" && hundredths % 100 !== 0) continue;
    const amountMinor = Math.round(major * exponent);
    const labelStart = classified.labelStart ?? (LABEL_SUFFIX.test(after) || LABEL_SUFFIX.test(clauseSuffix(context, end)) ? start : undefined);
    // A quoted amount reports someone's words (a pasted form note, an instruction). It counts
    // only when the price label stands outside the quotation: Verkaufspreis: „12470 EUR“.
    const quote = openingQuote(context, start);
    if (quote !== undefined && (classified.labelStart === undefined || classified.labelStart >= quote)) continue;
    if (labelStart === undefined && !attributableToSale(context, start, prefix.text)) continue;
    const candidate: PriceCandidate = {
      value: Object.freeze({ amountMinor, currency }),
      key: `${currency}:${amountMinor}`,
      start,
      end,
      ...(labelStart === undefined ? {} : { labelStart }),
      currencyAmbiguous: ambiguous,
    };
    if (ambiguous) ambiguousCurrency.push(candidate);
    else candidates.push(candidate);
  }
  const decision = decide(context, candidates);
  return {
    decision,
    monthlyOnly: decision.status === "none" && monthly > 0,
    currencyAmbiguous: decision.status === "none" ? ambiguousCurrency : [],
  };
}
