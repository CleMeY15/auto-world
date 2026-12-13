\set ON_ERROR_STOP on
DO $$ BEGIN
 IF to_regclass('aw_leparking.current_country') IS NOT NULL THEN
   RAISE EXCEPTION 'apply 008.down.sql before 004.down.sql';
 END IF;
 IF to_regclass('aw_leparking.taxonomy') IS NOT NULL THEN
   RAISE EXCEPTION 'apply 006.down.sql before 004.down.sql';
 END IF;
END $$;
DO $$ BEGIN
 IF to_regclass('aw_leparking.catalog_refresh_metrics') IS NOT NULL THEN
   RAISE EXCEPTION 'apply 005.down.sql before 004.down.sql';
 END IF;
END $$;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_observed_desc;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_observed_asc;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_year_desc;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_year_asc;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_km_desc;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_km_asc;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_price_desc;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_price_asc;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_fuel;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_brand_model;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_text;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.choices_identity;
DROP INDEX CONCURRENTLY IF EXISTS aw_leparking.current_identity;
DROP MATERIALIZED VIEW IF EXISTS aw_leparking.catalog_choices;
DROP MATERIALIZED VIEW IF EXISTS aw_leparking.catalog_current;
DROP FUNCTION IF EXISTS aw_leparking.catalog_fold(text);
