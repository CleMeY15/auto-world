#!/bin/sh
set -eu
case "${1:-}" in build|verify) ;; *) exit 64 ;; esac
cd "$(dirname "$0")/../../.."
if [ "$(id -u)" = 0 ] || [ "$(node --version)" != "v$(cat .nvmrc)" ]; then
    echo 'Une identité non privilégiée et le Node du dépôt sont requis.' >&2
    exit 1
fi
if [ "$1" = build ]; then
    test "$(pnpm --version)" = 10.15.0
    export AUTO_WORLD_RECETTE_BUILD=1 NEXT_PUBLIC_PRIVATE_WEB=1 NEXT_TELEMETRY_DISABLED=1
    pnpm --workspace-concurrency=1 --filter @auto-world/web... build
fi
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const output = 'apps/web/.next/';
const { config } = JSON.parse(readFileSync(output + 'required-server-files.json', 'utf8'));
assert.equal(config.basePath, '/recette');
assert.equal(config.env.AUTO_WORLD_DEMO_BASE_PATH, '/recette');
assert.ok(readFileSync(output + 'BUILD_ID', 'utf8').trim());
JS
test -s apps/web/.next/server/app/demo/page.js
test -s apps/web/.next/server/app/api/demo/v2/catalog/route.js
test -s apps/web/.next/server/app/api/demo/v2/search/route.js
test -s 'apps/web/.next/server/app/api/demo/v2/listings/[listingId]/route.js'
test -s apps/web/.next/server/app/api/demo/v3/search/route.js
