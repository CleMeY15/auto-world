\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF to_regclass('aw_leparking.taxonomy_site') IS NULL THEN
   ALTER TABLE aw_leparking.taxonomy RENAME TO taxonomy_site;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION aw_leparking.clear_taxonomy(failed text[])
RETURNS TABLE(brand text, brand_display text, model text, brand_slug text, model_id text, seen_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
 WITH old AS (DELETE FROM aw_leparking.taxonomy_site RETURNING *)
 SELECT brand, brand_display, model, brand_slug, model_id, seen_at FROM old WHERE brand = ANY(failed)
$$;
CREATE OR REPLACE VIEW aw_leparking.taxonomy AS
 SELECT s.*, 'site'::text AS source FROM aw_leparking.taxonomy_site s
 UNION ALL
 SELECT coalesce(b.brand,l.brand), coalesce(b.brand_display,l.brand), l.brand_key,
        l.model, l.model_key, b.brand_slug, NULL::text, l.seen_at, 'listing'
 FROM (
   SELECT brand_key, model_key, min(brand COLLATE "C") AS brand,
          min(model COLLATE "C") AS model, max(last_seen) AS seen_at
   FROM aw_leparking.catalog_current
   WHERE brand_key IS NOT NULL AND model_key IS NOT NULL
   GROUP BY brand_key, model_key
 ) l LEFT JOIN (
   SELECT DISTINCT ON (brand_key) brand_key, brand, brand_display, brand_slug
   FROM aw_leparking.taxonomy_site ORDER BY brand_key, brand, brand_slug, brand_display
 ) b USING (brand_key)
 WHERE NOT EXISTS (SELECT FROM aw_leparking.taxonomy_site s
                   WHERE (s.brand_key,s.model_key)=(l.brand_key,l.model_key));
GRANT SELECT ON aw_leparking.taxonomy TO aw_leparking_reader, af_rust_export_reader;
COMMIT;
