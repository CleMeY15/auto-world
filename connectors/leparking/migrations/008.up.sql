\set ON_ERROR_STOP on
-- Rebuild an interrupted concurrent index build when replaying this migration.
SELECT 'DROP INDEX CONCURRENTLY aw_leparking.current_country'
FROM pg_catalog.pg_index
WHERE indexrelid = to_regclass('aw_leparking.current_country') AND NOT indisvalid
\gexec
CREATE INDEX CONCURRENTLY IF NOT EXISTS current_country
ON aw_leparking.catalog_current (country_code, source_listing_id COLLATE "C")
INCLUDE (last_seen) WHERE eligible;
