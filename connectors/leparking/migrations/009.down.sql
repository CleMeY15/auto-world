\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path=aw_leparking,pg_catalog;
SET LOCAL lock_timeout='10s';
CREATE OR REPLACE VIEW catalogue AS SELECT o.page_id,o.source_id,o.source_listing_id,o.url,o.title,o.price_eur,o.year,o.mileage_km,o.fuel,o.gearbox,o.postal_code,o.country,l.first_seen,l.last_seen, o.internal_id, o.brand, o.model, o.version, o.currency, o.old_price_eur, o.published_on, o.color, o.category, o.engine, o.country_code, o.country_name, o.region, o.seller_site, o.original_url, o.detail_url, o.photos, o.seller_type, o.sponsored, o.anomalies FROM listing l JOIN observation o USING(page_id,source_id,source_listing_id);
DROP VIEW sweep_health;
DROP TABLE sweep_deferred,sweep_segment,sweep;
DROP INDEX observation_listing_history;
ALTER TABLE listing DROP COLUMN last_capture_id,DROP COLUMN sweep_cycle,DROP COLUMN sweep_key,DROP COLUMN withdrawn_at;
DROP TRIGGER quota_insert ON monthly_quota;
DROP FUNCTION account_monthly_insert();
DROP TABLE quota_usage;
REVOKE SELECT(brand,model_id) ON taxonomy_site FROM aw_leparking_writer;
COMMIT;
