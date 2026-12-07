\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF to_regclass('aw_leparking.sweep') IS NOT NULL THEN
   RAISE EXCEPTION 'apply 008.down.sql before 007.down.sql';
 END IF;
 IF to_regclass('aw_leparking.taxonomy_site') IS NOT NULL THEN
   DROP VIEW aw_leparking.taxonomy;
   ALTER TABLE aw_leparking.taxonomy_site RENAME TO taxonomy;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION aw_leparking.clear_taxonomy(failed text[])
RETURNS TABLE(brand text, brand_display text, model text, brand_slug text, model_id text, seen_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
 WITH old AS (DELETE FROM aw_leparking.taxonomy RETURNING *)
 SELECT brand, brand_display, model, brand_slug, model_id, seen_at FROM old WHERE brand = ANY(failed)
$$;
DROP FUNCTION IF EXISTS aw_leparking.taxonomy_brand_display(text);
COMMIT;
