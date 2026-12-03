\set ON_ERROR_STOP on
BEGIN;
DROP FUNCTION IF EXISTS aw_leparking.clear_taxonomy(text[]);
DROP TABLE IF EXISTS aw_leparking.taxonomy;
COMMIT;
