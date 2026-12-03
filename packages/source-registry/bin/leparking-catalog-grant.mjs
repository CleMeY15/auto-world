import { readFile } from "node:fs/promises";
import { evaluatePolicyEligibility } from "../dist/index.js";

export function catalogGrant(registry, now) {
  const request = { territory: "FR", audience: "consumer", acquisitionMethod: "crawl",
    fields: ["source_listing_id", "url", "description", "mileage", "price", "media"] };
  const decision = evaluatePolicyEligibility(registry, request, now);
  if (!decision.success || !decision.data.eligible || decision.data.sourceId !== "src_leparking_fr"
      || decision.data.policy.media.mode !== "reference") return null;
  const { authorization, retention } = decision.data.policy;
  return { valid_from: authorization.validFrom, valid_until: authorization.validUntil, seconds: retention.normalizedSeconds };
}

if (import.meta.main) {
  const registry = JSON.parse(await readFile(new URL("../data/private-catalog/src_leparking_fr.json", import.meta.url)));
  const grant = catalogGrant(registry, new Date().toISOString());
  if (grant) console.log(JSON.stringify(grant));
  else process.exitCode = 1;
}
