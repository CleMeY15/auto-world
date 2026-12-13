#!/usr/bin/env bash
# PostgreSQL privé sans TCP. Uniquement des identités synthétiques.
set -euo pipefail
cd "$(dirname "$0")"
: "${PG_TEST_IMAGE:?image PostgreSQL 17 locale requise}"
count=${1:-2000000}
[[ "$count" =~ ^(2000000|5000000|16000000)$ ]]
db=$(docker run --label autoworld.task=TASK-0222 --label autoworld.fixture=capacity --network none --cpus=1 --memory=768m -d -e POSTGRES_HOST_AUTH_METHOD=trust "$PG_TEST_IMAGE" -c listen_addresses='')
echo "PostgreSQL jetable : $db, volume $count" >&2
trap 'docker rm -fv "$db" >/dev/null' EXIT
for ((i=0;i<60;i++)); do
  if docker exec "$db" sh -c 'test "$(cat /proc/1/comm)" = postgres && pg_isready -q'; then break; fi
  sleep 1
done
sql() { docker exec -i "$db" psql -X -U postgres -v ON_ERROR_STOP=1 "$@"; }
for migration in 001 002 003; do sql < "migrations/$migration.up.sql" >/dev/null; done
sql -c "INSERT INTO aw_leparking.run VALUES (md5('run')::uuid,now(),'bench')"
for ((lo=1;lo<=count;lo+=100000)); do
  sql -v lo="$lo" -v hi="$((lo+99999))" <<'SQL' >/dev/null
BEGIN;
SET LOCAL search_path=aw_leparking;
INSERT INTO page SELECT md5(i::text)::uuid,md5('run')::uuid,repeat('0',64),'x','x','GET',200,now(),0
 FROM generate_series((:lo-1)/25,(:hi-1)/25) i;
INSERT INTO observation(page_id,source_id,source_listing_id,url,title,brand,model,year,price_eur,original_url,photos)
 SELECT md5(((i-1)/25)::text)::uuid,'src_leparking_fr',id,'x','Occasion '||id,'Marque '||(i%40),'Modèle '||(i%301),
 2000+i%25,1000+i%70000,'https://www.leparking.fr/tools/'||id||'/0/L/P.html',ARRAY['https://img.leparking.fr/'||id||'.jpg']
 FROM generate_series(:lo,:hi) i CROSS JOIN LATERAL (SELECT upper(lpad(to_hex(i),8,'0')) id) k;
INSERT INTO listing SELECT 'src_leparking_fr',upper(lpad(to_hex(i),8,'0')),md5(((i-1)/25)::text)::uuid,now(),now()
 FROM generate_series(:lo,:hi) i;
COMMIT;
SQL
done
sql < migrations/004.up.sql >/dev/null
sql <<'SQL'
SET search_path=aw_leparking;
\timing on
REFRESH MATERIALIZED VIEW CONCURRENTLY catalog_current;
REFRESH MATERIALIZED VIEW CONCURRENTLY catalog_choices;
SELECT count(*) FROM catalog_current WHERE eligible AND last_seen > now()-interval '8 days';
SELECT pg_total_relation_size('catalog_current'),pg_database_size(current_database());
SQL
"${BENCH_PYTHON:-python}" benchmark-counts.py | sql
