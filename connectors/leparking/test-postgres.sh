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
