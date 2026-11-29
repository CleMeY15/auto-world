import { readSyntheticRows } from "./read-synthetic-rows.mjs";

const distinctValues = `
WITH measurements AS (
  SELECT o.source_id, r.scope_id, o.listing_id, o.listing_version_id, observation->>'field' AS field,
    CASE observation->>'field' WHEN 'price' THEN observation#>>'{value,currency}'
      ELSE observation#>>'{value,unit}' END AS unit,
    (CASE observation->>'field' WHEN 'price' THEN observation#>>'{value,amountMinor}'
      ELSE observation#>>'{value,amount}' END)::numeric AS amount
  FROM aw_connector.observations o
  JOIN aw_connector.runs r USING (source_id, run_id)
  WHERE o.source_id = $1 AND r.status = 'completed' AND observation->>'field' IN ('price', 'mileage')
), distinct_amounts AS (
  SELECT DISTINCT source_id, scope_id, listing_id, listing_version_id, field, unit, amount FROM measurements
)
SELECT source_id AS "sourceId", scope_id AS "scopeId", listing_id AS "listingId",
  listing_version_id AS "listingVersionId", field, unit, array_agg(amount::text ORDER BY amount) AS "distinctValues"
FROM distinct_amounts
GROUP BY source_id, scope_id, listing_id, listing_version_id, field, unit
HAVING count(*) > 1
ORDER BY source_id, scope_id, listing_id, listing_version_id, field, unit
LIMIT 100`;

try {
  console.log(JSON.stringify(await readSyntheticRows(distinctValues), null, 2));
} catch {
  console.error("prototype_observation_values_failed");
  process.exitCode = 1;
}
