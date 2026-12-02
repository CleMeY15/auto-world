import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { evaluateCorpus, LATENCY_P95_BUDGET_MS, PRECISION_THRESHOLD, renderReport } from "./evaluation.mjs";

const report = evaluateCorpus();
const markdown = renderReport(report, `${process.platform}/${process.arch}`);
if (process.argv.includes("--write")) {
  writeFileSync(fileURLToPath(new URL("../corpus/REPORT.md", import.meta.url)), markdown);
}
process.stdout.write(markdown);
if (process.argv.includes("--details")) process.stdout.write(`\n${JSON.stringify({ missingChecks: report.missingChecks, evidenceViolations: report.evidenceViolations }, null, 2)}\n`);

const failing = report.fields.filter((item) => item.precision !== null && item.precision < PRECISION_THRESHOLD);
if (failing.length > 0 || report.missingChecks.length > 0 || report.evidenceViolations.length > 0 || report.latency.p95 > LATENCY_P95_BUDGET_MS) {
  process.exitCode = 1;
}
