\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE IF NOT EXISTS aw_leparking.taxonomy (
    brand text NOT NULL,
    brand_display text NOT NULL,
    brand_key text GENERATED ALWAYS AS (aw_leparking.catalog_fold(nullif(trim(brand), '-'))) STORED NOT NULL,
    model text,
    model_key text GENERATED ALWAYS AS (aw_leparking.catalog_fold(nullif(trim(model), '-'))) STORED,
    brand_slug text NOT NULL,
    model_id text,
    seen_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
    UNIQUE NULLS NOT DISTINCT (brand_key, model_key)
);
-- Snapshot replacement runs in the same transaction as the validated inserts.
CREATE OR REPLACE FUNCTION aw_leparking.clear_taxonomy(failed text[])
RETURNS TABLE(brand text, brand_display text, model text, brand_slug text, model_id text, seen_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
 WITH old AS (DELETE FROM aw_leparking.taxonomy RETURNING *)
 SELECT brand, brand_display, model, brand_slug, model_id, seen_at FROM old WHERE brand = ANY(failed)
$$;
REVOKE ALL ON FUNCTION aw_leparking.clear_taxonomy(text[]) FROM PUBLIC;
DO $$ DECLARE expected text; BEGIN
 FOREACH expected IN ARRAY ARRAY['aw_leparking_writer','aw_leparking_reader','af_rust_export_reader'] LOOP
   IF to_regrole(expected) IS NULL THEN RAISE EXCEPTION 'missing role %', expected; END IF;
 END LOOP;
END $$;
GRANT INSERT ON aw_leparking.taxonomy TO aw_leparking_writer;
-- PostgreSQL requires column SELECT on the conflict target.
GRANT SELECT (brand_key, model_key) ON aw_leparking.taxonomy TO aw_leparking_writer;
GRANT EXECUTE ON FUNCTION aw_leparking.clear_taxonomy(text[]) TO aw_leparking_writer;
GRANT SELECT ON aw_leparking.taxonomy TO aw_leparking_reader, af_rust_export_reader;
COMMIT;
