# TASK-0215 · Validation du minuteur catalogue

Tour de corrections 2, GPT-6.2 Astra via Codex direct VPS. Base #374 intégrée. Commandes exécutées depuis `connectors/leparking` avec le venv du connecteur.

| Commande | Sortie |
| --- | --- |
| `ruff check .` | All checks passed! |
| `mypy --check-untyped-defs --ignore-missing-imports .` | Success: no issues found in 14 source files |
| `python -m unittest discover` | Ran 44 tests, OK (skipped=11, tests PostgreSQL exécutés ci-dessous) |
| `PG_TEST_IMAGE=sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675 bash test-postgres.sh` | 10 tests, OK, puis 3 tests, OK. Refus attendu de 004.down, puis retrait ordonné réussi. |
| `systemd-analyze --user verify systemd/aw-leparking-catalog-refresh.{service,timer}` | Code 0 |
| `systemd-analyze --user security --offline=true systemd/aw-leparking-catalog-refresh.service` | Overall exposure level: 5.6 MEDIUM |

Le conteneur PostgreSQL 17 utilise un socket privé et le réseau désactivé. Les migrations couvrent 001 à 005, le rejeu de 005, ses révocations et la conservation des index après refus du retrait prématuré de 004.

Le scénario suspend le second REFRESH. Une connexion indépendante acquiert le verrou transactionnel du quota et valide une observation avec le véritable `storage.save()`. Le lecteur mesure 32 400 secondes de retard sur le passage concurrent ignoré et sur le passage initial. Le seuil personnalisé de 10 h autorise le passage concurrent. La révocation de MAINTAIN simule un échec isolé, puis un échec avec 9 h de retard. Le scénario vérifie aussi la collecte vide, la collecte ancienne à seuil personnalisé, les compteurs ANALYZE des deux vues, les arguments invalides, la perte de peuplement et la reprise par le propriétaire.

Le score 5,6 MEDIUM est une estimation statique de systemd-analyze. Sur ce VPS, `kernel.apparmor_restrict_unprivileged_userns=1`. La revue 2 a observé le même espace de montage que l’hôte, un répertoire personnel accessible en écriture et le /tmp de l’hôte malgré PrivateTmp, ProtectSystem et ProtectHome. L’unité retire ces trois directives pour décrire les protections effectives.

Commande d’essai depuis le connecteur (Bash). Le tableau reprend chaque propriété de service, y compris les directives répétées. Seule la commande de démarrage est remplacée. Le script de sonde emploie le Python du venv et le script du checkout.

```bash
set -eu
umask 077
d=$(mktemp -d)
pw=$(openssl rand -hex 18)
c=$(docker run -d -p 127.0.0.1::5432 -e POSTGRES_PASSWORD="$pw" -e POSTGRES_DB=aw376_probe sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675)
trap 'docker rm -fv "$c" >/dev/null; rm -rf "$d"' EXIT
port=$(docker port "$c" 5432/tcp | cut -d: -f2)
for i in {1..60}; do docker exec "$c" pg_isready -qh 127.0.0.1 && break; sleep 1; done
printf '127.0.0.1:%s:aw376_probe:postgres:%s\n' "$port" "$pw" >"$d/pass"
props=()
while IFS= read -r line; do
 case "$line" in ''|'['*|Description=*|ExecStart=*) continue;; esac
 props+=(-p "$line")
done <systemd/aw-leparking-catalog-refresh.service
systemd-run --user --wait --pipe --collect "${props[@]}" /bin/bash -ec '
export PGPASSFILE="$1"
unset PGPASSWORD
"$2" "$3" --help
"$2" - "$4" <<PY
import sys, psycopg2, os, socket, errno, stat
print([s for s in open("/proc/self/status") if s.startswith(("NoNewPrivs:", "Seccomp:"))])
try:
    socket.socket(socket.AF_NETLINK, socket.SOCK_RAW, 0)
except OSError as e:
    assert e.errno in (errno.EPERM, errno.EAFNOSUPPORT), e
else:
    raise RuntimeError("AF_NETLINK allowed")
assert stat.S_IMODE(os.stat(os.environ["PGPASSFILE"]).st_mode) == 0o600
with psycopg2.connect(host="127.0.0.1", port=sys.argv[1], dbname="aw376_probe", user="postgres") as db:
    with db.cursor() as cur:
        cur.execute("select current_database(), inet_client_addr()")
        print(cur.fetchone())
PY
' _ "$d/pass" "$HOME/.local/share/aw-leparking/venv/bin/python" "$PWD/refresh_catalog.py" "$port"
```

L’unité transitoire a affiché l’aide, puis confirmé NoNewPrivs=1, Seccomp=2 et le refus de la socket AF_NETLINK. La connexion TCP via le port publié sur 127.0.0.1 a retourné `aw376_probe` avec le pgpass temporaire en mode 0600. Résultat systemd : `status=0/SUCCESS`, 179 ms. Le conteneur et son volume ont été supprimés. Aucune unité installée ou activée.
