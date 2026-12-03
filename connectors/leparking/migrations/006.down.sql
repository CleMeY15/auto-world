\set ON_ERROR_STOP on
BEGIN;
DROP FUNCTION aw_leparking.clear_taxonomy();
DROP TABLE aw_leparking.taxonomy;
COMMIT;
