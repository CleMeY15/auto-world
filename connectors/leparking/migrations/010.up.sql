\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path = aw_leparking, pg_catalog;
SET LOCAL lock_timeout = '10s';

-- As for the current listing (ADR-0045), the greatest page UUID wins a capture tie.
CREATE VIEW price_history WITH (security_barrier) AS
 SELECT DISTINCT ON (o.source_listing_id, p.observed_at)
        o.source_listing_id, p.observed_at, o.price_eur
 FROM observation o
 JOIN page p ON p.id = o.page_id
 JOIN listing l USING (source_id, source_listing_id)
 WHERE l.withdrawn_at IS NULL
 ORDER BY o.source_listing_id, p.observed_at, p.id DESC;
GRANT SELECT ON price_history TO af_rust_export_reader;
COMMIT;
