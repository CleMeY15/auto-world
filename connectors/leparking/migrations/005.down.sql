\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF to_regclass('aw_leparking.taxonomy') IS NOT NULL THEN
   RAISE EXCEPTION 'apply 006.down.sql before 005.down.sql';
 END IF;
END $$;
DROP VIEW IF EXISTS aw_leparking.catalog_refresh_metrics;
REVOKE MAINTAIN ON aw_leparking.catalog_current, aw_leparking.catalog_choices
  FROM aw_leparking_refresher;
REVOKE USAGE ON SCHEMA aw_leparking FROM aw_leparking_refresher;
COMMIT;
