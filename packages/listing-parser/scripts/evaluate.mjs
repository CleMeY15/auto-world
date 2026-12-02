import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { evaluateCorpus, evaluateCorpusPartitions, evaluateReviews, LATENCY_P95_BUDGET_MS, passesPrecision, renderReport } from "./evaluation.mjs";

const report = evaluateCorpus();
const reviews = [...evaluateCorpusPartitions(), ...evaluateReviews()];
const markdown = renderReport(report, reviews, `${process.platform}/${process.arch}`);
if (process.argv.includes("--write")) {
  writeFileSync(fileURLToPath(new URL("../corpus/REPORT.md", import.meta.url)), markdown);
}
process.stdout.write(markdown);
if (process.argv.includes("--details")) process.stdout.write(`\n${JSON.stringify({ missingChecks: report.missingChecks, evidenceViolations: report.evidenceViolations }, null, 2)}\n`);

if ([report, ...reviews].some((sample) => !passesPrecision(sample) || sample.evidenceViolations.length > 0 || sample.latency.p95 > LATENCY_P95_BUDGET_MS)) {
  process.exitCode = 1;
}
