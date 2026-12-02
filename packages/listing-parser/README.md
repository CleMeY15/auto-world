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

`analysis` holds four blocks: `fields` (declared values), `missing` (with reason `absent`, `conflicting`, `ambiguous` or `unrecognized`), `checks` (neutral, deterministic inconsistencies) and `requests` (questions and documents). Copy is left to the consumer; the package returns codes and numbers only.

## Guarantees

- **Zero invention.** Every declared field carries one to three excerpts; `excerpt === normalizedText.slice(start, end)`. A final guard drops any value that cannot be read back from its own excerpts (`evidenceSupports`). A property test checks this on 2 000 random texts.
- **Abstention over guessing.** Distinct labeled values are a contradiction, distinct unlabeled values an ambiguity: the field stays unknown and a check explains why. `k€`, a bare `$`, `cv` without `DIN`, and day/month order outside French or German text are not guessed.
- **Inert, bounded input.** Text is NFKC-normalized, format and control characters are removed, and nothing in it is interpreted. Input over `LISTING_TEXT_MAX_LENGTH` (20 000 UTF-16 units) is refused without analysis. Instruction-like sentences only produce the `instruction_like_text` check.
- **Buyer corrections** (`toCorrections`, `parseCorrection`) are parsed again on every read, marked `origin: "corrected"` and keep the replaced excerpts.

## Coverage

French and German first, English when cheap: number formats `12 500`, `12.500`, `12,500`, `12'500`; km, miles, `Tkm`; kW, ch, PS, hp (`CV fiscaux` ignored); EUR, CHF, GBP, KRW (including `만원`), USD only when written `USD`/`US$`; first registration, model year and listing-title year; fuel, gearbox, body, country and postal code when labeled.

Make and model resolve only against the taxonomy release passed in. The bundled `SYNTHETIC_LISTING_TAXONOMY` and its production periods are fictitious; real makes are reported as not recognized until a licensed release exists.

## Evaluation

`corpus/listings.mjs` holds 64 listings written for this purpose (French, German, English), annotated field by field, with traps. `pnpm --filter @auto-world/listing-parser eval` rewrites [`corpus/REPORT.md`](corpus/REPORT.md) and fails below 0.95 precision on any field, on a missing expected check, an inconsistent excerpt or a p95 latency above 50 ms. `pnpm --filter @auto-world/listing-parser test` asserts the same thresholds and that the report is current. `node scripts/inspect.mjs "<text>"` prints one analysis.

The corpus and the rules have the same author; an independent held-out corpus is still needed before claiming general accuracy.
