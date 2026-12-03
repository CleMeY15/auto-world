import type { attribution } from "./attribution.js";
import type { ListingEvidence, ListingLanguage } from "./types.js";

/**
 * Normalizes untrusted listing text before any matching:
 * NFKC (full-width digits, ligatures, no-break spaces), unified line breaks,
 * format characters removed (zero-width, bidi overrides), other controls blanked.
 * The result is inert data; nothing in it is ever interpreted as an instruction.
 */
export function normalizeListingText(raw: string): string {
  let text = raw.normalize("NFKC").replace(/\r\n?/gu, "\n").replace(/[\u2028\u2029]/gu, "\n");
  text = text.replace(/\p{Cf}/gu, "");
  // Remaining controls (\p{Cc}) except the line feed become plain spaces.
  return text.replace(/(?!\n)\p{Cc}/gu, " ");
}

/** Lower-cases without changing UTF-16 offsets, and unifies apostrophes. */
export function foldForMatch(text: string): string {
  let out = "";
  for (const character of text) {
    const lower = character.toLowerCase();
    out += lower.length === character.length ? lower : character;
  }
  return out.replace(/[’‘ʼ`´]/gu, "'");
}

export interface Clause { readonly start: number; readonly end: number }

const CLAUSE_BREAK = /[\n;!?•|()[\]{}]|,(?=\s)|\.(?=\s+\p{Lu})|\s[-–—]\s|:(?=\s*\n)/gu;

/** Splits text into clauses; context rules never look across a clause boundary. */
export function splitClauses(text: string): readonly Clause[] {
  const clauses: Clause[] = [];
  let start = 0;
  for (const match of text.matchAll(CLAUSE_BREAK)) {
    if (match.index > start) clauses.push({ start, end: match.index });
    start = match.index + match[0].length;
  }
  if (start < text.length) clauses.push({ start, end: text.length });
  return clauses;
}

export function clauseAt(clauses: readonly Clause[], offset: number): Clause {
  let low = 0;
  let high = clauses.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const clause = clauses[middle]!;
    if (offset < clause.start) high = middle - 1;
    else if (offset >= clause.end) low = middle + 1;
    else return clause;
  }
  return { start: offset, end: offset };
}

// A semicolon can introduce a restriction on the preceding value. A dot within
// a number, initialism or common listing abbreviation does not end a sentence.
const SENTENCE_BREAK = /\n|(?<!(?<![\p{L}\p{N}])(?:ca|env|approx|ez|bj|reg|immat|sfr|fr|[a-z]))\.(?=\s|$)|[!?]+(?=\s|$)/giu;

function splitSentences(text: string): readonly Clause[] {
  const sentences: Clause[] = [];
  let start = 0;
  for (const match of text.matchAll(SENTENCE_BREAK)) {
    const end = match.index + (match[0] === "\n" ? 0 : match[0].length);
    if (start < end) sentences.push({ start, end });
    start = match.index + match[0].length;
  }
  if (start < text.length) sentences.push({ start, end: text.length });
  return sentences;
}

export interface TextContext {
  readonly text: string;
  readonly folded: string;
  readonly clauses: readonly Clause[];
  readonly sentences: readonly Clause[];
  readonly firstLineEnd: number;
  readonly headingAt?: ReturnType<typeof attribution>["headingAt"];
  readonly admit?: ReturnType<typeof attribution>["admit"];
  readonly language: ListingLanguage;
}

const STOPWORDS: Readonly<Record<Exclude<ListingLanguage, "unknown">, ReadonlySet<string>>> = {
  fr: new Set(["le", "la", "les", "de", "des", "du", "et", "avec", "très", "pour", "est", "une", "un", "sur", "vends", "vend", "état", "aucun", "frais", "pas", "à", "en", "au", "boîte", "révision"]),
  de: new Set(["der", "die", "das", "und", "mit", "sehr", "für", "ist", "ein", "eine", "nicht", "zu", "von", "guter", "gepflegt", "verkaufe", "fahrzeug", "unfallfrei", "auf", "bei", "im", "aus", "neue"]),
  en: new Set(["the", "and", "with", "very", "for", "is", "a", "an", "of", "on", "to", "good", "condition", "selling", "car", "full", "history", "new", "in", "no", "from"]),
};

export function detectLanguage(folded: string): ListingLanguage {
  const scores = { fr: 0, de: 0, en: 0 };
  for (const [word] of folded.matchAll(/\p{L}+/gu)) {
    if (STOPWORDS.fr.has(word)) scores.fr++;
    if (STOPWORDS.de.has(word)) scores.de++;
    if (STOPWORDS.en.has(word)) scores.en++;
  }
  const ranked = (Object.entries(scores) as [Exclude<ListingLanguage, "unknown">, number][]).sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  if (best![1] < 2 || best![1] === second![1]) return "unknown";
  return best![0];
}

export function createContext(text: string): TextContext {
  const folded = foldForMatch(text);
  const firstContent = text.search(/\S/u);
  const firstLineEnd = firstContent < 0 ? 0 : (() => {
    const index = text.indexOf("\n", firstContent);
    return index < 0 ? text.length : index;
  })();
  return { text, folded, clauses: splitClauses(text), sentences: splitSentences(text), firstLineEnd, language: detectLanguage(folded) };
}

export function evidence(context: TextContext, start: number, end: number): ListingEvidence {
  return Object.freeze({ source: "listing" as const, start, end, excerpt: context.text.slice(start, end) });
}

export function sentenceEvidence(context: TextContext, valueStart: number, valueEnd: number): NonNullable<ListingEvidence["sentence"]> {
  const sentence = clauseAt(context.sentences, valueStart);
  let start = sentence.start;
  let end = Math.max(sentence.end, valueEnd);
  while (start < valueStart && /\s/u.test(context.text[start]!)) start++;
  while (end > valueEnd && /\s/u.test(context.text[end - 1]!)) end--;
  const wholeStart = start;
  const wholeEnd = end;
  const limit = 160;
  if (end - start > limit) {
    // Keep the value in view and leave room for trailing qualifications.
    const size = Math.max(limit, valueEnd - valueStart);
    start = Math.max(start, Math.min(valueStart - 32, end - size));
    end = Math.min(end, start + size);
    if (/[\uDC00-\uDFFF]/u.test(context.text[start] ?? "")) start--;
    if (/[\uDC00-\uDFFF]/u.test(context.text[end] ?? "")) end++;
  }
  return Object.freeze({
    start, end, excerpt: context.text.slice(start, end), valueStart, valueEnd,
    clippedStart: start > wholeStart, clippedEnd: end < wholeEnd,
  });
}

/** Folded text of the clause before `offset`, limited to `limit` code units. */
export function clausePrefix(context: TextContext, offset: number, limit = 60): { readonly text: string; readonly start: number } {
  const clause = clauseAt(context.clauses, offset);
  const start = Math.max(clause.start, offset - limit);
  return { text: context.folded.slice(start, offset), start };
}

/** Folded text of the clause after `offset`, limited to `limit` code units. */
export function clauseSuffix(context: TextContext, offset: number, limit = 40): string {
  const clause = clauseAt(context.clauses, Math.max(offset - 1, 0));
  return context.folded.slice(offset, Math.min(clause.end, offset + limit));
}

/** Last match of `pattern` in `text`. `pattern` must be global. */
export function lastMatch(text: string, pattern: RegExp): { readonly index: number; readonly end: number } | undefined {
  let found: { index: number; end: number } | undefined;
  for (const match of text.matchAll(pattern)) found = { index: match.index, end: match.index + match[0].length };
  return found;
}

/** Word boundary that also understands accented letters. */
export const B = "(?<![\\p{L}\\p{N}])";
export const E = "(?![\\p{L}\\p{N}])";

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
