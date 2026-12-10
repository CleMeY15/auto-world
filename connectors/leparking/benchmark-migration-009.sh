#!/usr/bin/env bash
# Durée et verrous de 009.up, puis WAL d'un passage simulé, sur une copie
# synthétique de la taille relevée en production (~800 000 offres, `observation`
# ~620 Mio index compris). PostgreSQL privé sans TCP, identités synthétiques.
set -euo pipefail
cd "$(dirname "$0")"
: "${PG_TEST_IMAGE:?image PostgreSQL 17 locale requise}"
count=${1-800000}
if ! [[ "$count" =~ ^[1-9][0-9]{5,6}$ ]] || (( count > 2000000 )); then
  echo "Taille invalide : entier entre 100000 et 2000000 attendu." >&2
  exit 2
fi
db=$(docker run --label autoworld.task=TASK-0222 --label autoworld.fixture=migration --network none --cpus=1 --memory=768m -d -e POSTGRES_HOST_AUTH_METHOD=trust "$PG_TEST_IMAGE" -c listen_addresses='')
echo "PostgreSQL jetable : $db, $count offres" >&2
trap 'docker rm -fv "$db" >/dev/null' EXIT
for ((i=0;i<60;i++)); do
  if docker exec "$db" sh -c 'test "$(cat /proc/1/comm)" = postgres && pg_isready -q'; then break; fi
  sleep 1
done
sql() { docker exec -i "$db" psql -X -U postgres -v ON_ERROR_STOP=1 "$@"; }
sql -c 'CREATE ROLE aw_leparking_refresher LOGIN CONNECTION LIMIT 2; CREATE ROLE aw_leparking_reader LOGIN;
 CREATE ROLE aw_leparking_writer LOGIN; CREATE ROLE af_rust_export_reader LOGIN' >/dev/null
for migration in 001 002 003; do sql < "migrations/$migration.up.sql" >/dev/null; done
sql -c "INSERT INTO aw_leparking.run VALUES (md5('run')::uuid,now(),'bench')" >/dev/null
# Largeurs ajustées pour approcher 618 Mio : titre de 100 caractères, une photo de
# 90 caractères, URL d'origine et de détail, champs typés renseignés.
for ((lo=1;lo<=count;lo+=100000)); do
  sql -v lo="$lo" -v hi="$((lo+99999 < count ? lo+99999 : count))" <<'SQL' >/dev/null
BEGIN;
SET LOCAL search_path=aw_leparking;
INSERT INTO page SELECT md5(i::text)::uuid,md5('run')::uuid,repeat('0',64),'x','x','POST',200,now(),0
 FROM generate_series((:lo-1)/23,(:hi-1)/23) i ON CONFLICT DO NOTHING;
INSERT INTO observation(page_id,source_id,source_listing_id,url,title,price_eur,year,mileage_km,fuel,gearbox,
 postal_code,country,internal_id,brand,model,version,currency,published_on,color,category,engine,country_code,
 country_name,region,seller_site,original_url,detail_url,photos,seller_type,sponsored)
 SELECT md5(((i-1)/23)::text)::uuid,'src_leparking_fr',id,'https://www.leparking.fr/voiture-occasion/x.html',
 rpad('Occasion '||id||' ',100,'abcdefghij'),1000+i%70000,2000+i%25,i%300000,'Diesel','Manuelle',
 lpad((i%95000)::text,5,'0'),'France',i,'Marque '||(i%40),'Modèle '||(i%301),'1.5 BlueHDi 130 S&S EAT8 Allure',
 'EUR',current_date-i%60,'Gris','Berline','1.5 BlueHDi 130','FR','France','Île-de-France','www.exemple-annonces.fr',
 'https://www.leparking.fr/tools/'||id||'/0/L/P.html','https://www.leparking.fr/voiture-occasion-detail/x/'||id||'.html',
 ARRAY[rpad('https://img.leparking.fr/'||id||'/',90,'0')],'professionnel',false
 FROM generate_series(:lo,:hi) i CROSS JOIN LATERAL (SELECT upper(lpad(to_hex(i),8,'0')) id) k;
INSERT INTO listing SELECT 'src_leparking_fr',upper(lpad(to_hex(i),8,'0')),md5(((i-1)/23)::text)::uuid,now()-interval '1 day',now()
 FROM generate_series(:lo,:hi) i;
INSERT INTO monthly_quota SELECT date_trunc('month',now())::date,upper(lpad(to_hex(i),8,'0')) FROM generate_series(:lo,:hi) i;
COMMIT;
SQL
done
for migration in 004 005 006 007 008; do sql < "migrations/$migration.up.sql" >/dev/null; done
sql <<'SQL' >/dev/null
SET search_path=aw_leparking;
GRANT SELECT, INSERT ON run,page,observation,listing,monthly_quota TO aw_leparking_writer;
GRANT SELECT ON segment TO aw_leparking_writer;
GRANT UPDATE(status) ON run TO aw_leparking_writer;
GRANT UPDATE(first_seen,last_seen,page_id) ON listing TO aw_leparking_writer;
VACUUM ANALYZE;
CHECKPOINT;
SQL
echo "== Tailles avant 009"
sql -Atc "SELECT 'observation', pg_total_relation_size('aw_leparking.observation'), pg_size_pretty(pg_total_relation_size('aw_leparking.observation'))
 UNION ALL SELECT 'listing', pg_total_relation_size('aw_leparking.listing'), pg_size_pretty(pg_total_relation_size('aw_leparking.listing'))"
echo "== 009.up chronométrée instruction par instruction"
# Le verrou ACCESS EXCLUSIVE sur listing est pris par ALTER TABLE et gardé
# jusqu'au COMMIT ; SHARE sur observation par CREATE INDEX, jusqu'au COMMIT.
start=$(date +%s%N)
{ echo '\timing on'; cat migrations/009.up.sql; } | sql --echo-queries 2>&1 |
  awk '/^Time:/{print last " | " $0; next} /^[A-Z]/ && !/^[A-Z ]+( [0-9]+)*$/{last=substr($0,1,80)}'
echo "Durée murale totale de 009.up : $(( ($(date +%s%N) - start) / 1000000 )) ms"
sql -Atc "SELECT 'observation_listing_history', pg_size_pretty(pg_relation_size('aw_leparking.observation_listing_history'))
 UNION ALL SELECT 'listing_active_age', pg_size_pretty(pg_relation_size('aw_leparking.listing_active_age'))"
echo "== WAL d'un passage simulé (deux mises à jour de listing par offre, un reçu par page de 23)"
sql <<'SQL'
SET search_path=aw_leparking;
CREATE PROCEDURE bench_pass(n int) LANGUAGE plpgsql AS $$
DECLARE lo int := 1; capture uuid;
BEGIN
 WHILE lo <= n LOOP
  capture := gen_random_uuid();
  INSERT INTO page VALUES (capture,md5('run')::uuid,repeat('1',64),'x','x','POST',200,now(),0);
  UPDATE listing SET last_seen=now(),last_capture_id=capture
   WHERE source_id='src_leparking_fr'
   AND source_listing_id IN (SELECT upper(lpad(to_hex(i),8,'0')) FROM generate_series(lo,lo+22) i);
  UPDATE listing SET sweep_cycle=1,sweep_key=md5(lo::text)::uuid
   WHERE source_id='src_leparking_fr'
   AND source_listing_id IN (SELECT upper(lpad(to_hex(i),8,'0')) FROM generate_series(lo,lo+22) i);
  COMMIT;
  lo := lo + 23;
 END LOOP;
END $$;
SELECT pg_current_wal_lsn() AS before \gset
\timing on
SELECT count(*)::int AS n FROM listing \gset
CALL bench_pass(:n);
\timing off
SELECT pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), :'before')) AS wal_pass,
       round(pg_wal_lsn_diff(pg_current_wal_lsn(), :'before') / (SELECT count(*) FROM listing)) AS wal_bytes_per_listing,
       current_setting('checkpoint_timeout') AS checkpoint_timeout, current_setting('max_wal_size') AS max_wal_size,
       current_setting('full_page_writes') AS full_page_writes;
SELECT pg_size_pretty(pg_total_relation_size('listing')) AS listing_after_pass;
SQL
