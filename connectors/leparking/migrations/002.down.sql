BEGIN;
SET LOCAL search_path=aw_leparking,pg_catalog;
DROP TABLE segment;
DROP VIEW catalogue;
ALTER TABLE observation
 DROP COLUMN internal_id,
 DROP COLUMN brand,
 DROP COLUMN model,
 DROP COLUMN version,
 DROP COLUMN currency,
 DROP COLUMN old_price_eur,
 DROP COLUMN published_on,
 DROP COLUMN color,
 DROP COLUMN category,
 DROP COLUMN engine,
 DROP COLUMN country_code,
 DROP COLUMN country_name,
 DROP COLUMN region,
 DROP COLUMN seller_site,
 DROP COLUMN original_url,
 DROP COLUMN detail_url,
 DROP COLUMN photos,
 DROP COLUMN seller_type,
 DROP COLUMN sponsored,
 DROP COLUMN anomalies;
CREATE VIEW catalogue AS SELECT o.page_id,o.source_id,o.source_listing_id,o.url,o.title,o.price_eur,o.year,o.mileage_km,o.fuel,o.gearbox,o.postal_code,o.country,l.first_seen,l.last_seen FROM listing l JOIN observation o USING(page_id,source_id,source_listing_id);
DO $grants$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='aw_leparking_reader') THEN
   GRANT SELECT ON catalogue TO aw_leparking_reader;
 END IF;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='aw_leparking_writer') THEN
   REVOKE UPDATE(price_eur,year,mileage_km,fuel,gearbox,postal_code,country) ON observation FROM aw_leparking_writer;
 END IF;
END
$grants$;
COMMIT;
