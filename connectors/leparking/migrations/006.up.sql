\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE aw_leparking.taxonomy (
    brand text NOT NULL,
    brand_key text GENERATED ALWAYS AS (aw_leparking.catalog_fold(nullif(trim(brand), '-'))) STORED NOT NULL,
    model text,
    model_key text GENERATED ALWAYS AS (aw_leparking.catalog_fold(nullif(trim(model), '-'))) STORED,
    brand_slug text NOT NULL,
    model_id text,
    seen_at timestamptz NOT NULL DEFAULT transaction_timestamp(),
    UNIQUE NULLS NOT DISTINCT (brand_key, model_key)
);
-- Snapshot replacement runs in the same transaction as the validated inserts.
CREATE FUNCTION aw_leparking.clear_taxonomy() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
AS $$ DELETE FROM aw_leparking.taxonomy $$;
REVOKE ALL ON FUNCTION aw_leparking.clear_taxonomy() FROM PUBLIC;
DO $$ BEGIN
 IF to_regrole('aw_leparking_writer') IS NOT NULL THEN
   GRANT INSERT, UPDATE ON aw_leparking.taxonomy TO aw_leparking_writer;
   GRANT EXECUTE ON FUNCTION aw_leparking.clear_taxonomy() TO aw_leparking_writer;
 END IF;
 IF to_regrole('aw_leparking_reader') IS NOT NULL THEN
   GRANT SELECT ON aw_leparking.taxonomy TO aw_leparking_reader;
 END IF;
 IF to_regrole('af_rust_export_reader') IS NOT NULL THEN
   GRANT SELECT ON aw_leparking.taxonomy TO af_rust_export_reader;
 END IF;
END $$;
COMMIT;
