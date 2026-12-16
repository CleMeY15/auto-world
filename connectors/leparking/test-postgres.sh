#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
container=""
cleanup() {
  if [[ -n $container ]]; then docker stop "$container" >/dev/null; docker rm -v "$container" >/dev/null; fi
  rmdir "$tmp/socket" "$tmp"
}
trap cleanup EXIT
mkdir -m 0777 "$tmp/socket"
container=$(docker run -d --memory 768m --cpus 1 --network none --label autoworld.task=TASK-0211 \
  -e POSTGRES_DB=aw0211_disposable -e POSTGRES_HOST_AUTH_METHOD=trust \
  -v "$tmp/socket:/var/run/postgresql" "${PG_TEST_IMAGE:-postgres:17}" \
  -c listen_addresses='')
for ((i=0;i<60;i++)); do
  if docker exec "$container" sh -c 'test "$(cat /proc/1/comm)" = postgres && pg_isready -q'; then break; fi
  sleep 1
done
export AW0211_TEST_SOCKET="$tmp/socket"
python -m unittest -v test_postgres

# Apply the psql migrations exactly as on release, on the same disposable socket.
psql_test() {
  docker exec -i "$container" psql -X -U postgres -d aw0211_disposable -v ON_ERROR_STOP=1 "$@"
}
psql_test -c 'CREATE ROLE aw_leparking_refresher LOGIN CONNECTION LIMIT 2; CREATE ROLE aw_leparking_reader LOGIN'
for migration in 001.up 002.up 003.up 004.up 005.up 005.up 005.down; do
  psql_test < "migrations/$migration.sql" >/dev/null
done
psql_test <<'SQL'
DO $$ BEGIN
 IF has_table_privilege('aw_leparking_refresher','aw_leparking.catalog_current','MAINTAIN')
 OR has_schema_privilege('aw_leparking_refresher','aw_leparking','USAGE')
 OR to_regclass('aw_leparking.catalog_refresh_metrics') IS NOT NULL THEN
   RAISE EXCEPTION 'incomplete rollback of 005';
 END IF;
END $$;
GRANT USAGE ON SCHEMA aw_leparking TO aw_leparking_reader;
SQL
psql_test < migrations/005.up.sql >/dev/null
python -m unittest -v test_refresh_postgres

if psql_test < migrations/004.down.sql >"$tmp/rollback.log" 2>&1; then
  exit 1
fi
grep -F 'apply 005.down.sql before 004.down.sql' "$tmp/rollback.log"
rm "$tmp/rollback.log"
psql_test -c "SELECT 'aw_leparking.current_identity'::regclass, 'aw_leparking.choices_identity'::regclass"
if psql_test < migrations/006.up.sql >"$tmp/missing-role.log" 2>&1; then exit 1; fi
grep -F 'missing role aw_leparking_writer' "$tmp/missing-role.log"
rm "$tmp/missing-role.log"
psql_test -c "CREATE ROLE aw_leparking_writer LOGIN; CREATE ROLE af_rust_export_reader LOGIN; GRANT USAGE ON SCHEMA aw_leparking TO aw_leparking_writer, af_rust_export_reader"
psql_test < migrations/006.up.sql
psql_test < migrations/006.up.sql
psql_test -c "SELECT 1 / (has_table_privilege('aw_leparking_writer','aw_leparking.taxonomy','INSERT') AND NOT has_table_privilege('aw_leparking_writer','aw_leparking.taxonomy','UPDATE'))::int"
for n in 005 004; do
  if psql_test < "migrations/$n.down.sql" >"$tmp/rollback.log" 2>&1; then exit 1; fi
  grep -F "apply 006.down.sql before $n.down.sql" "$tmp/rollback.log"
done
rm "$tmp/rollback.log"
psql_test < migrations/007.up.sql
psql_test < migrations/007.up.sql
if psql_test < migrations/006.down.sql >"$tmp/rollback.log" 2>&1; then exit 1; fi
grep -F 'apply 007.down.sql before 006.down.sql' "$tmp/rollback.log"
rm "$tmp/rollback.log"
python -m unittest -v test_taxonomy
psql_test <<'SQL'
SET search_path = aw_leparking;
INSERT INTO run VALUES (gen_random_uuid(), now(), 'taxonomy-test');
INSERT INTO page SELECT gen_random_uuid(), id, repeat('0',64), 'test','test','GET',200,now(),0
 FROM run WHERE status='taxonomy-test';
INSERT INTO observation (page_id,source_id,source_listing_id,url,title,brand,model,original_url)
 SELECT p.id,'src_leparking_fr',v.id,'test','test',v.brand,v.model,
 CASE WHEN v.model <> 'hidden' THEN 'https://www.leparking.fr/tools/' || v.id || '/0/L/P.html' END FROM page p
 JOIN run r ON r.id=p.run_id CROSS JOIN (VALUES ('00000901','TESST','a'),('00000902','TESST','B'),('00000903','TESST','b'),
 ('00000904','TESST','hidden'),('00000905','MV AGUSTA','F3')) v(id,brand,model)
 WHERE r.status='taxonomy-test';
INSERT INTO listing SELECT source_id,source_listing_id,page_id,now(),now() FROM observation
 WHERE source_listing_id IN ('00000901','00000902','00000903','00000904','00000905');
REFRESH MATERIALIZED VIEW catalog_current;
REFRESH MATERIALIZED VIEW catalog_choices;
SET ROLE aw_leparking_writer;
INSERT INTO taxonomy_site(brand,brand_display,model,brand_slug) VALUES ('TESST','Tesst','A','tesst');
RESET ROLE;
SET ROLE af_rust_export_reader;
SELECT 1 / ((count(*)=2 AND array_agg(source ORDER BY model_key)=ARRAY['site','listing'])
 AND bool_and(brand_display='Tesst' AND brand_slug='tesst'))::int
 FROM taxonomy WHERE brand_key='tesst';
SELECT 1 / (count(*)=1)::int FROM taxonomy WHERE brand_key='mv agusta' AND brand_display='MV Agusta'
 AND brand_slug IS NULL AND model_id IS NULL AND source='listing' AND model='F3';
SQL
psql_test < migrations/008.up.sql
psql_test < migrations/008.up.sql
psql_test -c "SELECT 1 / indisvalid::int FROM pg_index WHERE indexrelid = 'aw_leparking.current_country'::regclass"
if psql_test < migrations/004.down.sql >"$tmp/rollback.log" 2>&1; then exit 1; fi
grep -F 'apply 008.down.sql before 004.down.sql' "$tmp/rollback.log"
rm "$tmp/rollback.log"
signature() {
  psql_test -Atc "SELECT attnum,attname,atttypid,atttypmod,attcollation FROM pg_attribute WHERE attrelid='aw_leparking.catalogue'::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum"
}
before=$(signature)
country_index=$(psql_test -Atc "SELECT 'aw_leparking.current_country'::regclass::oid")
psql_test <<'SQL'
SET search_path=aw_leparking;
GRANT SELECT, INSERT ON run,page,observation,listing,monthly_quota TO aw_leparking_writer;
GRANT SELECT ON segment TO aw_leparking_writer;
GRANT UPDATE(status) ON run TO aw_leparking_writer;
GRANT UPDATE(first_seen,last_seen,page_id) ON listing TO aw_leparking_writer;
SQL
AW0222_TEST_CONTAINER="$container" python -m unittest -v test_postgres.MigrationLock.test_up
psql_test < migrations/009.up.sql
[[ $(signature) == "$before" ]]
psql_test -c "REFRESH MATERIALIZED VIEW CONCURRENTLY aw_leparking.catalog_current"
[[ $(psql_test -Atc "SELECT indexrelid FROM pg_index WHERE indexrelid='aw_leparking.current_country'::regclass AND indisvalid") == "$country_index" ]]
if psql_test < migrations/007.down.sql >"$tmp/rollback.log" 2>&1; then exit 1; fi
grep -F 'apply 009.down.sql before 007.down.sql' "$tmp/rollback.log"
rm "$tmp/rollback.log"
observations=$(psql_test -Atc 'SELECT count(*) FROM aw_leparking.observation')
psql_test < migrations/010.up.sql
psql_test <<'SQL'
SET search_path = aw_leparking;
SET ROLE af_rust_export_reader;
SELECT 1 / (array_agg(attname::text ORDER BY attnum) =
    ARRAY['source_listing_id','observed_at','price_eur'])::int
 FROM pg_attribute WHERE attrelid='price_history'::regclass AND attnum>0 AND NOT attisdropped;
SELECT 1 / (count(*)=1)::int FROM price_history WHERE source_listing_id='00000901';
SELECT 1 / (count(*)=1)::int FROM price_history WHERE source_listing_id='00000902';
SELECT 1 / coalesce('security_barrier=true' = ANY(reloptions), false)::int
 FROM pg_class WHERE oid='price_history'::regclass;
SELECT 1 / (NOT has_table_privilege('price_history','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'))::int;
SELECT 1 / (NOT has_table_privilege(t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
            AND NOT has_any_column_privilege(t,'SELECT,INSERT,UPDATE,REFERENCES'))::int
 FROM unnest(ARRAY['observation','page','listing']) t;
SQL
# The reader's predicate must run on the visible control, never on a withdrawn row.
notices=$(psql_test -q 2>&1 <<'SQL'
BEGIN;
SET LOCAL search_path = aw_leparking;
UPDATE listing SET withdrawn_at=now() WHERE source_listing_id='00000902';
SET LOCAL ROLE af_rust_export_reader;
SET LOCAL client_min_messages = notice;
CREATE FUNCTION pg_temp.probe(id text, observed timestamptz) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE COST 0.0001 AS $$
BEGIN
 RAISE NOTICE 'history-probe % %', id, observed;
 RETURN true;
END $$;
SELECT count(*) FROM price_history WHERE pg_temp.probe(source_listing_id, observed_at);
ROLLBACK;
SQL
) || { echo "$notices" >&2; exit 1; }
[[ $notices == *"history-probe 00000901 "* && $notices != *"history-probe 00000902 "* ]]
psql_test < migrations/010.down.sql
psql_test -c "SELECT 1 / (to_regclass('aw_leparking.price_history') IS NULL)::int"
[[ $(psql_test -Atc 'SELECT count(*) FROM aw_leparking.observation') == "$observations" ]]
AW0222_TEST_SOCKET="$tmp/socket" python -m unittest -v test_continuous.WorldSweep
AW0222_TEST_CONTAINER="$container" python -m unittest -v test_postgres.MigrationLock.test_down
psql_test < migrations/009.down.sql
[[ $(signature) == "$before" ]]
psql_test -c "SELECT 1 / (count(*)=3)::int FROM aw_leparking.monthly_quota WHERE source_listing_id LIKE 'DEMO%'"
psql_test < migrations/008.down.sql
psql_test -c "SELECT 1 / (to_regclass('aw_leparking.current_country') IS NULL)::int"
psql_test < migrations/007.down.sql
psql_test < migrations/007.down.sql
psql_test < migrations/006.down.sql
psql_test < migrations/006.down.sql
psql_test -c "SELECT 1 / (to_regclass('aw_leparking.taxonomy') IS NULL AND to_regprocedure('aw_leparking.clear_taxonomy(text[])') IS NULL)::int"
psql_test < migrations/005.down.sql
psql_test < migrations/004.down.sql
psql_test < migrations/003.down.sql
psql_test < migrations/002.down.sql
psql_test < migrations/001.down.sql
