import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { inventory } from "./images.mjs";

const ID = String.raw`(?:CVE-\d{4}-\d{4,}|GHSA(?:-[23456789cfghjmpqrvwx]{4}){3})`;
const LINE = new RegExp(String.raw`^(${ID}) (\S+@sha256:[0-9a-f]{64}) exp:(\d{4}-\d{2}-\d{2}) proof:(https:\/\/\S+) reason:(.+)$`);

// Validates every line of the exception file, then returns the Trivy ignore entries for one image.
// `known` lists the exact references of the audited inventory; a line naming any other reference is refused.
export function exceptionsFor(source, image, now = new Date(), known = [image]) {
  const today = Date.parse(now.toISOString().slice(0, 10));
  const result = [];
  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const match = LINE.exec(line);
    if (!match || !match[5].trim() || !URL.canParse(match[4])) {
      throw new Error(`Invalid exception at line ${index + 1}`);
    }
    const [, id, reference, date] = match;
    if (!known.includes(reference)) {
      throw new Error(`Unknown image reference for ${id} at line ${index + 1}; use the exact repository@sha256 form of the inventory`);
    }
    const expiry = Date.parse(date);
    if (!Number.isFinite(expiry) || new Date(expiry).toISOString().slice(0, 10) !== date ||
        expiry <= now.getTime() || expiry > today + 30 * 86400000) {
      throw new Error(`Expired or invalid expiry for ${id} at line ${index + 1}`);
    }
    if (image === reference) result.push(`${id} exp:${date}`);
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const known = inventory(process.argv[4] ? [process.argv[4]] : undefined, process.argv[5]).map((entry) => entry.image);
  const source = readFileSync(process.argv[3] ?? "infra/trivyignore", "utf8");
  console.log(exceptionsFor(source, process.argv[2], new Date(), known).join("\n"));
}
