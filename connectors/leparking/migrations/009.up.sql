\set ON_ERROR_STOP on
BEGIN;
SET LOCAL search_path=aw_leparking,pg_catalog;
-- Fail fast instead of queueing every reader behind a waiting exclusive lock.
SET LOCAL lock_timeout='10s';
-- Keep monthly_quota and its full history. Initialize once while excluding writers.
LOCK TABLE monthly_quota IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE quota_usage(month date PRIMARY KEY, used bigint NOT NULL);
INSERT INTO quota_usage SELECT month,count(*) FROM monthly_quota GROUP BY month;
CREATE FUNCTION account_monthly_insert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO aw_leparking.quota_usage AS q SELECT month,count(*) FROM incoming GROUP BY month
 ON CONFLICT(month) DO UPDATE SET used=q.used+excluded.used;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION account_monthly_insert() FROM PUBLIC;
CREATE TRIGGER quota_insert AFTER INSERT ON monthly_quota REFERENCING NEW TABLE AS incoming
 FOR EACH STATEMENT EXECUTE FUNCTION account_monthly_insert();

CREATE TABLE sweep (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 active_limit int CHECK(active_limit>0), scope_ready boolean NOT NULL DEFAULT false, boundary_remaining int,
 deferred_count bigint NOT NULL DEFAULT 0, unique_seen bigint NOT NULL DEFAULT 0, site_expected int, status text NOT NULL DEFAULT 'planning',
 CHECK(status IN ('planning','running','complete','partial'))
);
CREATE UNIQUE INDEX sweep_open ON sweep ((true)) WHERE finished_at IS NULL;
-- Only organic identities read inside the selected scope while the stock is
-- full. Reconcile them with admissions, then discard the keys at cycle close.
CREATE TABLE sweep_deferred (
 cycle bigint NOT NULL REFERENCES sweep, source_listing_id text NOT NULL,
 PRIMARY KEY(cycle,source_listing_id)
);
GRANT SELECT,INSERT,DELETE ON sweep_deferred TO aw_leparking_writer;
CREATE TABLE sweep_segment (
 cycle bigint NOT NULL REFERENCES sweep, key uuid NOT NULL, parent uuid, resolved_brand text, spec jsonb NOT NULL,
 boundary boolean NOT NULL DEFAULT false, priority int NOT NULL, expected int NOT NULL, measured int, state text NOT NULL DEFAULT 'pending',
 cursor_page int NOT NULL DEFAULT 1, seen text[] NOT NULL DEFAULT '{}',
 full_started_at timestamptz, due_at timestamptz NOT NULL, retried boolean NOT NULL DEFAULT false, head_at timestamptz, reason text,
 PRIMARY KEY(cycle,key)
);
CREATE INDEX sweep_children ON sweep_segment(cycle,parent);
CREATE INDEX sweep_deadline ON sweep_segment(cycle,due_at,priority,key) WHERE state='pending';
CREATE INDEX sweep_pending ON sweep_segment(cycle,priority,key) WHERE state='pending';
CREATE INDEX sweep_heads ON sweep_segment(cycle,head_at) WHERE state='done';
CREATE INDEX observation_listing_history ON observation(source_listing_id,page_id);
ALTER TABLE listing ADD COLUMN last_capture_id uuid, ADD COLUMN sweep_cycle bigint, ADD COLUMN sweep_key uuid,
 ADD COLUMN withdrawn_at timestamptz;
CREATE INDEX listing_active_age ON listing(last_seen) WHERE withdrawn_at IS NULL;
CREATE VIEW sweep_health AS
 SELECT (SELECT min(started_at) FROM sweep) AS first_start,
        (SELECT max(finished_at) FROM sweep WHERE status='complete') AS last_covered_finish,
        (SELECT started_at FROM sweep ORDER BY id DESC LIMIT 1) AS latest_start,
        (SELECT status FROM sweep WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 1) AS last_result,
        (SELECT finished_at-started_at>interval '96 hours' FROM sweep WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 1) AS last_late;
GRANT SELECT ON sweep_health TO aw_leparking_reader;
GRANT SELECT,INSERT,UPDATE ON sweep,sweep_segment TO aw_leparking_writer;
GRANT SELECT ON quota_usage TO aw_leparking_writer;
GRANT SELECT(brand,model_id) ON taxonomy_site TO aw_leparking_writer;
GRANT UPDATE(last_capture_id,sweep_cycle,sweep_key,withdrawn_at) ON listing TO aw_leparking_writer;
CREATE OR REPLACE VIEW catalogue AS SELECT o.page_id,o.source_id,o.source_listing_id,o.url,o.title,o.price_eur,o.year,o.mileage_km,o.fuel,o.gearbox,o.postal_code,o.country,l.first_seen,l.last_seen, o.internal_id, o.brand, o.model, o.version, o.currency, o.old_price_eur, o.published_on, o.color, o.category, o.engine, o.country_code, o.country_name, o.region, o.seller_site, o.original_url, o.detail_url, o.photos, o.seller_type, o.sponsored, o.anomalies FROM listing l JOIN observation o USING(page_id,source_id,source_listing_id) WHERE l.withdrawn_at IS NULL;
COMMIT;
