BEGIN;
SET LOCAL search_path=aw_leparking,pg_catalog;
ALTER TABLE observation
 ADD COLUMN IF NOT EXISTS internal_id bigint,
 ADD COLUMN IF NOT EXISTS brand text,
 ADD COLUMN IF NOT EXISTS model text,
 ADD COLUMN IF NOT EXISTS version text,
 ADD COLUMN IF NOT EXISTS currency text,
 ADD COLUMN IF NOT EXISTS old_price_eur int,
 ADD COLUMN IF NOT EXISTS published_on date,
 ADD COLUMN IF NOT EXISTS color text,
 ADD COLUMN IF NOT EXISTS category text,
 ADD COLUMN IF NOT EXISTS engine text,
 ADD COLUMN IF NOT EXISTS country_code text,
 ADD COLUMN IF NOT EXISTS country_name text,
 ADD COLUMN IF NOT EXISTS region text,
 ADD COLUMN IF NOT EXISTS seller_site text,
 ADD COLUMN IF NOT EXISTS original_url text,
 ADD COLUMN IF NOT EXISTS detail_url text,
 ADD COLUMN IF NOT EXISTS photos text[],
 ADD COLUMN IF NOT EXISTS seller_type text,
 ADD COLUMN IF NOT EXISTS sponsored boolean,
 ADD COLUMN IF NOT EXISTS anomalies int;
CREATE OR REPLACE VIEW catalogue AS SELECT o.page_id,o.source_id,o.source_listing_id,o.url,o.title,o.price_eur,o.year,o.mileage_km,o.fuel,o.gearbox,o.postal_code,o.country,l.first_seen,l.last_seen, o.internal_id, o.brand, o.model, o.version, o.currency, o.old_price_eur, o.published_on, o.color, o.category, o.engine, o.country_code, o.country_name, o.region, o.seller_site, o.original_url, o.detail_url, o.photos, o.seller_type, o.sponsored, o.anomalies FROM listing l JOIN observation o USING(page_id,source_id,source_listing_id);
CREATE TABLE IF NOT EXISTS segment (
 month date NOT NULL, brand text NOT NULL, country text NOT NULL, brand_id text NOT NULL, country_id text NOT NULL,
 year_min int, year_max int, expected int NOT NULL, capped boolean NOT NULL, status text NOT NULL DEFAULT 'pending',
 cursor_page int NOT NULL DEFAULT 1, last_run uuid REFERENCES run, previous_ids text[] NOT NULL DEFAULT '{}',
 page_offset int NOT NULL DEFAULT 0, previous_hash text,
 UNIQUE NULLS NOT DISTINCT(month,brand_id,country_id,year_min,year_max)
);
DO $grants$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='aw_leparking_writer') THEN
   GRANT SELECT, INSERT ON segment TO aw_leparking_writer;
   GRANT UPDATE(status,cursor_page,previous_ids,page_offset,last_run,previous_hash) ON segment TO aw_leparking_writer;
   GRANT UPDATE(price_eur,year,mileage_km,fuel,gearbox,postal_code,country,internal_id,brand,model,version,currency,old_price_eur,published_on,color,category,engine,country_code,country_name,region,seller_site,original_url,detail_url,photos,seller_type,sponsored,anomalies)
     ON observation TO aw_leparking_writer;
 END IF;
END
$grants$;
COMMIT;
