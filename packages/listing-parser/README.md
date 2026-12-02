# `@auto-world/listing-parser`

Deterministic analysis of a listing text pasted by a buyer ([TASK-0209](../../roadmap/tasks/TASK-0209-listing-copilot.md)). No LLM, no network, no storage: a pure function that runs in the browser.

```ts
import { analyzeListing, SYNTHETIC_LISTING_TAXONOMY, SYNTHETIC_MODEL_YEAR_RANGES } from "@auto-world/listing-parser";

const result = analyzeListing(text, {
  reference: { year: 2026, month: 12 },      // month used by age rules, passed in for determinism
  taxonomy: SYNTHETIC_LISTING_TAXONOMY,       // any parsed @auto-world/vehicle-taxonomy release
  modelYearRanges: SYNTHETIC_MODEL_YEAR_RANGES,
});
// { status: "empty" } | { status: "too_long", length, maximum } | { status: "analyzed", analysis }
```

`analysis` exposes attributed or buyer-supplied values in `fields`, unconfirmed candidates in `suggestions`, and the `missing`, `checks` and `requests` derived from the known fields. The consumer provides display copy.

## Guarantees

- **Zero invention.** Every declared field carries one to three excerpts; `excerpt === normalizedText.slice(start, end)`. The UI can use a separate sentence span with exact matched-value offsets and clipping flags. A final guard drops any value that cannot be read back from its own excerpts (`evidenceSupports`). A property test checks this on 2 000 random texts.
- **Attribution before selection.** Explicit labels and a short title on a multiline listing can attribute a value. A first-person sale statement can attribute the identity of a single vehicle. Sentence qualifiers and unrecognized block headings can withhold attribution. Sale prices require an allowed amount suffix and no contradictory sale signal in the listing. Suggestions keep the original restricted heading when present. A clear current fuel clause can supersede an earlier conversion target. Other candidates carry excerpts and a reason for confirmation. Pending suggestions stay outside the field values used by consumers and derived checks. Ambiguous units and currencies require a manual entry.
- **Inert, bounded input.** Text is NFKC-normalized, format and control characters are removed, and nothing in it is interpreted. Input over `LISTING_TEXT_MAX_LENGTH` (20 000 UTF-16 units) is refused without analysis. Instruction-like sentences only produce the `instruction_like_text` check.
- **Buyer corrections** (`toCorrections`, `parseCorrection`) are parsed again on every read. A manual correction keeps the replaced excerpts and uses `origin: "corrected"`. A confirmed suggestion is matched against the current candidates, keeps its listing evidence and uses `origin: "confirmed"`.

## Coverage

French and German first, English when cheap: number formats `12 500`, `12.500`, `12,500`, `12'500`; km, miles, `Tkm`; kW, ch, PS, hp (`CV fiscaux` ignored); EUR, CHF, GBP, KRW (including `만원`), USD only when written `USD`/`US$`; first registration, model year and listing-title year; fuel, gearbox, body, country and postal code when labeled.

Make and model resolve only against the taxonomy release passed in. The bundled `SYNTHETIC_LISTING_TAXONOMY` and its production periods are fictitious; real makes are reported as not recognized until a licensed release exists.

## Evaluation

`corpus/listings.mjs` holds 64 listings written for this purpose (French, German, English), annotated field by field, with traps. `pnpm --filter @auto-world/listing-parser eval` rewrites [`corpus/REPORT.md`](corpus/REPORT.md) and reports realistic and stress cases separately for the original corpus and five Astra review samples. The original corpus and the ordinary partitions require 0.95 precision per declared field. Every partition requires zero false declared prices. Evidence integrity and the p95 budget of 50 ms are also checked. It reports coverage both before and after including correct suggestions. `pnpm --filter @auto-world/listing-parser test` asserts the same thresholds and that the report is current. `node scripts/inspect.mjs "<text>"` prints one analysis.

The review samples were consulted during development and now serve as regression guards. Performance on previously unseen listings remains unmeasured.
