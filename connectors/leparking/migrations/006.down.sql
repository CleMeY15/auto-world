\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF to_regclass('aw_leparking.taxonomy_site') IS NOT NULL THEN
   RAISE EXCEPTION 'apply 007.down.sql before 006.down.sql';
 END IF;
END $$;
DROP FUNCTION IF EXISTS aw_leparking.clear_taxonomy(text[]);
DROP TABLE IF EXISTS aw_leparking.taxonomy;
COMMIT;
