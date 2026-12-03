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
-- Keep word casing aligned with taxonomy.display_name and brand_display.json.
CREATE OR REPLACE FUNCTION aw_leparking.taxonomy_brand_display(label text) RETURNS text
LANGUAGE plpgsql IMMUTABLE STRICT PARALLEL SAFE SET search_path = pg_catalog AS $$
 DECLARE name text; pos integer; token text; start_at integer := 1;
 BEGIN
 IF label <> upper(label) AND label <> lower(label) THEN RETURN label; END IF;
 WITH words AS (
   SELECT part[1] AS word, n FROM regexp_matches(upper(label),
     '([[:alnum:]]+|[^[:alnum:]]+)', 'g') WITH ORDINALITY AS t(part,n)
 )
   SELECT string_agg(CASE
     WHEN word = ANY(ARRAY['AC','AMC','BAW','BMW','BSA','BYD','DAF','DS','EMW','FAW','FSO','GAC','GAZ','GMC','HRG','IFA','IZH','JAC','KTM','MAN','MG','MV','NIO','NSU','ORA','PGO','RAM','TVR','UAZ','UMM','VW','XEV','ZAZ','ZIL','ZX']) OR (word=upper(label) AND word ~ '^[B-DF-HJ-NP-TV-Z]{2,4}$') THEN word
     WHEN n>1 AND lower(word) IN ('and','et','de','du','des','la','le','von','van','di','da') THEN lower(word)
     ELSE initcap(word) END, '' ORDER BY n) INTO name FROM words;
 LOOP
   pos := regexp_instr(name, '\mMc[ -]?[A-Za-z]', start_at);
   EXIT WHEN pos = 0 OR pos IS NULL;
   token := substring(substr(name,pos) FROM '^Mc[ -]?[A-Za-z]');
   name := overlay(name placing 'Mc' || upper(right(token,1)) from pos for length(token));
   start_at := pos + 3;
 END LOOP;
 RETURN name;
 END
$$;
CREATE OR REPLACE VIEW aw_leparking.taxonomy AS
 SELECT s.*, 'site'::text AS source FROM aw_leparking.taxonomy_site s
 UNION ALL
 SELECT coalesce(b.brand, upper(br.display)),
        coalesce(b.brand_display, aw_leparking.taxonomy_brand_display(br.display)), l.brand,
        l.display, l.value, b.brand_slug, NULL::text, l.last_seen, 'listing'
 FROM aw_leparking.catalog_choices l
 JOIN aw_leparking.catalog_choices br ON br.facet='brand' AND br.brand='' AND br.value=l.brand
 LEFT JOIN (
   SELECT DISTINCT ON (brand_key) brand_key, brand, brand_display, brand_slug
   FROM aw_leparking.taxonomy_site ORDER BY brand_key, brand, brand_slug, brand_display
 ) b ON b.brand_key=l.brand
 WHERE l.facet='model' AND NOT EXISTS (SELECT FROM aw_leparking.taxonomy_site s
                   WHERE (s.brand_key,s.model_key)=(l.brand,l.value));
GRANT SELECT ON aw_leparking.taxonomy TO aw_leparking_reader, af_rust_export_reader;
COMMIT;
