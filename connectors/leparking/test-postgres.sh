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
container=$(docker run -d --network none --label autoworld.task=TASK-0211 \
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
python -m unittest -v test_taxonomy
psql_test < migrations/006.down.sql
psql_test < migrations/006.down.sql
psql_test -c "SELECT 1 / (to_regclass('aw_leparking.taxonomy') IS NULL AND to_regprocedure('aw_leparking.clear_taxonomy(text[])') IS NULL)::int"
psql_test < migrations/005.down.sql
psql_test < migrations/004.down.sql
