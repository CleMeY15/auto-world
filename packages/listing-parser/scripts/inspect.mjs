import { analyzeListing, SYNTHETIC_LISTING_TAXONOMY as taxonomy, SYNTHETIC_MODEL_YEAR_RANGES as modelYearRanges } from "@auto-world/listing-parser";
const text = process.argv[2];
const r = analyzeListing(text, { reference: { year: 2026, month: 12 }, taxonomy, modelYearRanges });
if (r.status !== "analyzed") { console.log(r); process.exit(0); }
const a = r.analysis;
console.log("lang", a.language);
for (const [k, f] of Object.entries(a.fields)) console.log(k, JSON.stringify(f.value), "<=", f.evidence.map(e => JSON.stringify(e.excerpt)).join(" | "));
console.log("missing", a.missing.map(m => m.field + ":" + m.reason).join(", "));
console.log("checks", a.checks.map(c => c.id + JSON.stringify(c.params) + c.evidence.map(e=>e.excerpt).join("|")).join("\n  "));
console.log("requests", a.requests.map(q => q.id).join(", "));
