import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function exceptionsFor(source, image, now = new Date()) {
  const today = Date.parse(now.toISOString().slice(0, 10));
  const result = [];
  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(CVE-\d{4}-\d{4,}) (\S+@sha256:[0-9a-f]{64}) exp:(\d{4}-\d{2}-\d{2}) proof:(https:\/\/\S+) reason:(.+)$/.exec(line);
    if (!match || !match[5].trim() || !URL.canParse(match[4])) {
      throw new Error(`Invalid exception at line ${index + 1}`);
    }
    const [, cve, reference, date] = match;
    const expiry = Date.parse(date);
    if (!Number.isFinite(expiry) || new Date(expiry).toISOString().slice(0, 10) !== date ||
        expiry <= now.getTime() || expiry > today + 30 * 86400000) {
      throw new Error(`Expired or invalid expiry for ${cve} at line ${index + 1}`);
    }
    if (image === reference) result.push(`${cve} exp:${date}`);
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(exceptionsFor(readFileSync("infra/trivyignore", "utf8"), process.argv[2]).join("\n"));
}
