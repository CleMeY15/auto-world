#!/bin/sh
# Vérifier le build web puis son backend via le socket de la recette avant bascule.
set -eu
product() {
    curl --silent --show-error --fail --max-time 10 \
        --unix-socket "${PRIVATE_WEB_SOCKET:-/run/aw-private-recette/web.sock}" \
        -H 'Host: 127.0.0.1:3111' "$@"
}
page=$(product http://localhost/recette/demo)
case "$page" in *'Prototype local persistant'*) ;; *) exit 1 ;; esac
case "$page" in *'href="/acces/deconnexion"'*) ;; *) exit 1 ;; esac
case "$page" in *'src="/recette/_next/static/'*) ;; *) exit 1 ;; esac
query='{"schemaVersion":2,"sort":"price_asc","makeId":"make_aurora_fictive","modelId":"model_aurora_a1_fictif","firstRegistrationYear":2016,"priceMaxMinor":4000000,"mileageMaxKm":200000}'
product -H 'Content-Type: application/json' -H 'Origin: http://127.0.0.1:3111' \
    --data-binary "$query" http://localhost/recette/api/demo/v2/search | /usr/bin/python3 -I -c '
import json, sys
try:
    result = json.load(sys.stdin)["data"]
    rows = result["results"][:2]
    values = [(r["price"]["value"]["amountMinor"], r["price"]["value"]["currency"],
               r["mileage"]["value"]["amount"], r["mileage"]["value"]["unit"]) for r in rows]
    ok = (result["dataMode"] == "synthetic" and result["fixtureVersion"] == "synthetic-prototype-web-v2"
          and values == [(802500, "EUR", 10125, "km"), (852500, "EUR", 12625, "km")])
except (ValueError, KeyError, TypeError):
    ok = False
sys.exit(0 if ok else "Le candidat ne présente pas le profil synthétique de la recette.")
'
