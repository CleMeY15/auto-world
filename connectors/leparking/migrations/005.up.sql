\set ON_ERROR_STOP on
BEGIN;
-- The DBA provisions the login separately, as for the writer and reader.
GRANT USAGE ON SCHEMA aw_leparking TO aw_leparking_refresher;
GRANT MAINTAIN ON aw_leparking.catalog_current, aw_leparking.catalog_choices
  TO aw_leparking_refresher;

CREATE OR REPLACE VIEW aw_leparking.catalog_refresh_metrics AS
SELECT (SELECT max(last_seen) FROM aw_leparking.listing) AS collected,
       max(last_seen) AS displayed, count(*) AS current_rows,
       (SELECT count(*) FROM aw_leparking.catalog_choices) AS choices_rows
FROM aw_leparking.catalog_current;
GRANT SELECT ON aw_leparking.catalog_refresh_metrics TO aw_leparking_reader;
COMMIT;
