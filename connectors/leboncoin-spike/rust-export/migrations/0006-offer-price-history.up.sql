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
    IF NOT EXISTS (SELECT 1 FROM pg_trigger t
          WHERE t.tgrelid = to_regclass('aw_acquisition_trial.rust_exports')
            AND t.tgname = 'guard_rust_vehicle_evidence' AND NOT t.tgisinternal
            AND t.tgenabled IN ('O', 'A') AND t.tgtype = 23 AND t.tgqual IS NULL
            AND t.tgfoid = to_regprocedure('aw_acquisition_trial.guard_rust_vehicle_evidence()')
            AND obj_description(t.oid, 'pg_trigger') = 'autofind-private-rust-features/v1'
            AND obj_description(t.tgfoid, 'pg_proc') = 'autofind-private-rust-features/v1'
            AND obj_description(to_regprocedure('aw_acquisition_trial.valid_rust_vehicle_evidence(bytea,jsonb)'),
                                'pg_proc') = 'autofind-private-rust-features/v1')
    THEN RAISE EXCEPTION 'structured_price_guard_required'; END IF;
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

-- Check each price against its immutable raw proof as well as requiring 0005.
-- Re-enabling a disabled trigger does not retroactively validate intervening writes.
CREATE VIEW aw_acquisition_trial.catalog_rust_price_history WITH (security_barrier = true) AS
SELECT n.item->>'source_listing_id' AS source_listing_id, e.exported_at AS record_at,
       e.export_sha256 AS proof, e.retain_until,
       CASE WHEN jsonb_typeof(n.item->'price_amount_minor') = 'number'
                  AND (n.item->'price_amount_minor')::text ~ '^[1-9][0-9]{0,13}00$'
            THEN CASE WHEN (n.item->>'price_amount_minor')::bigint <= 9007199254740991 AND EXISTS (
                SELECT 1 FROM jsonb_array_elements(convert_from(e.raw_bytes, 'UTF8')::jsonb) raw(item)
                WHERE jsonb_typeof(raw.item->'source_listing_id') = 'string'
                  AND raw.item->'source_listing_id' = n.item->'source_listing_id'
                  AND jsonb_typeof(raw.item->'prix') = 'string'
                  AND (raw.item->>'prix') || '00' = (n.item->'price_amount_minor')::text
                  AND raw.item->'sale_price_evidence' = jsonb_build_object(
                    'schema', 'searchData.ads.offer.price/v1', 'list_id', n.item->'source_listing_id',
                    'currency', 'EUR', 'amount_minor', n.item->'price_amount_minor')
            ) THEN (n.item->>'price_amount_minor')::bigint END END AS cents
FROM aw_acquisition_trial.rust_exports e
CROSS JOIN LATERAL jsonb_array_elements(e.listings) n(item)
WHERE NOT ((n.item->>'source_listing_id') = ANY(e.suppressed_listings)) AND e.retain_until > CURRENT_TIMESTAMP;

COMMENT ON VIEW aw_acquisition_trial.catalog_dom_price_history IS 'autofind-offer-price-history/v1';
COMMENT ON VIEW aw_acquisition_trial.catalog_rust_price_history IS 'autofind-offer-price-history/v1';
REVOKE ALL ON aw_acquisition_trial.catalog_dom_price_history, aw_acquisition_trial.catalog_rust_price_history FROM PUBLIC;
COMMIT;
