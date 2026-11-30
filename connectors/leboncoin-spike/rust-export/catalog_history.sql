WITH candidates AS (
    SELECT record_at, 'source_capture' AS kind, proof, cents, NULL::timestamptz AS retain_until
    FROM aw_acquisition_trial.catalog_dom_price_history
    WHERE source_listing_id = %(listing_id)s AND batch_ids && %(dom_batch_ids)s::text[]
    UNION ALL
    SELECT record_at, 'file_export', proof, cents, retain_until
    FROM aw_acquisition_trial.catalog_rust_price_history
    WHERE source_listing_id = %(listing_id)s AND proof = ANY(%(export_ids)s::text[])
), admitted AS (
    SELECT *, least(record_at + %(normalized_seconds)s * interval '1 second', retain_until,
                    %(valid_until)s::timestamptz) AS deadline
    FROM candidates WHERE record_at >= %(valid_from)s::timestamptz AND record_at <= CURRENT_TIMESTAMP
)
SELECT record_at, kind, cents, deadline,
       min(deadline) FILTER (WHERE record_at = %(primary_at)s AND kind = %(primary_kind)s) OVER () AS primary_deadline
FROM admitted WHERE deadline > CURRENT_TIMESTAMP
ORDER BY record_at DESC, kind COLLATE "C", proof COLLATE "C"
LIMIT 51;
