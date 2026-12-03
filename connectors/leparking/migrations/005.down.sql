\set ON_ERROR_STOP on
BEGIN;
DROP VIEW IF EXISTS aw_leparking.catalog_refresh_metrics;
REVOKE MAINTAIN ON aw_leparking.catalog_current, aw_leparking.catalog_choices
  FROM aw_leparking_refresher;
REVOKE USAGE ON SCHEMA aw_leparking FROM aw_leparking_refresher;
COMMIT;
