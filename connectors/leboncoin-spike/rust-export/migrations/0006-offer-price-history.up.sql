BEGIN;
SET LOCAL search_path = pg_catalog;
SET LOCAL lock_timeout = '5s';
SELECT pg_advisory_xact_lock(109624, 137100);
DO $$ BEGIN
    IF current_database() <> 'autoworld'
       OR obj_description('aw_acquisition_trial.rust_exports'::regclass, 'pg_class')
          IS DISTINCT FROM 'aw-leboncoin-native-export/v1'
       OR obj_description('aw_acquisition_trial.catalog_rust_provenance'::regclass, 'pg_class')
          IS DISTINCT FROM 'autofind-catalog-publication/v1'
       OR obj_description('aw_acquisition_trial.catalog_dom_provenance'::regclass, 'pg_class')
          IS DISTINCT FROM 'autofind-catalog-publication/v1'
    THEN RAISE EXCEPTION 'wrong_project_catalogue'; END IF;
END $$;

CREATE VIEW aw_acquisition_trial.catalog_dom_price_history WITH (security_barrier = true) AS
SELECT r.source_listing_id, r.captured_at AS record_at, r.observation_sha256 AS proof,
       ARRAY(SELECT b.batch_id FROM aw_acquisition_trial.batch_entries b
             WHERE b.observation_sha256 = r.observation_sha256 AND b.source_listing_id = r.source_listing_id) AS batch_ids,
       CASE WHEN o.normalized_json#>>'{fields,price,status}' = 'observed'
                 AND price->>'currency' = 'EUR' AND jsonb_typeof(price->'amountMinor') = 'number'
                 AND price->>'amountMinor' ~ '^[0-9]{1,16}$'
            THEN CASE WHEN (price->>'amountMinor')::bigint <= 9007199254740991
                      THEN (price->>'amountMinor')::bigint END END AS cents
FROM aw_acquisition_trial.raw_observations r JOIN aw_acquisition_trial.observations o USING (observation_sha256)
CROSS JOIN LATERAL (SELECT o.normalized_json#>'{fields,price,value}' AS price) p
WHERE r.source_id = 'leboncoin' AND r.original_url = 'https://www.leboncoin.fr/ad/voitures/' || r.source_listing_id
  AND o.normalized_json#>>'{source,name}' = r.source_id
  AND o.normalized_json#>>'{source,listing_id}' = r.source_listing_id
  AND o.normalized_json#>>'{source,original_url}' = r.original_url
  AND o.normalized_json->>'schema_version' = 'leboncoin-replay/v1' AND o.normalized_json->>'status' = 'listing';

CREATE VIEW aw_acquisition_trial.catalog_rust_price_history WITH (security_barrier = true) AS
SELECT r.source_listing_id, e.exported_at AS record_at, e.export_sha256 AS proof, e.retain_until,
       CASE WHEN r.price_amount_minor BETWEEN 0 AND 9007199254740991 THEN r.price_amount_minor END AS cents
FROM aw_acquisition_trial.rust_exports e
CROSS JOIN LATERAL jsonb_to_recordset(e.listings) AS r(source_listing_id text, price_amount_minor bigint)
WHERE NOT (r.source_listing_id = ANY(e.suppressed_listings)) AND e.retain_until > CURRENT_TIMESTAMP;

COMMENT ON VIEW aw_acquisition_trial.catalog_dom_price_history IS 'autofind-offer-price-history/v1';
COMMENT ON VIEW aw_acquisition_trial.catalog_rust_price_history IS 'autofind-offer-price-history/v1';
REVOKE ALL ON aw_acquisition_trial.catalog_dom_price_history, aw_acquisition_trial.catalog_rust_price_history FROM PUBLIC;
COMMIT;
