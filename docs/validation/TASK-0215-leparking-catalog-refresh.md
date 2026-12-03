# TASK-0215 · Validation du minuteur catalogue

Depuis `connectors/leparking` avec le venv du connecteur activé :

| Commande | Résultat |
| --- | --- |
| `ruff check .` | All checks passed! |
| `mypy --check-untyped-defs --ignore-missing-imports .` | Success: no issues found in 13 source files |
| `python -m unittest -v test_connector test_full_listing test_regressions` | 28 tests, OK |
| `PG_TEST_IMAGE=sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675 bash test-postgres.sh` | 6 tests existants et 1 scénario de rafraîchissement, OK |
| `systemd-analyze --user verify systemd/aw-leparking-catalog-refresh.{service,timer}` | Code 0 |

Le conteneur utilise une image locale, un socket privé et le réseau désactivé. La base empilée contient 001, 002 et 004. La migration 003 du plan de collecte est dans la PR indépendante #373. Le test applique 005 deux fois, la retire, contrôle les révocations puis la réapplique. Le login dédié rafraîchit les deux projections alors que SELECT et UPDATE sur listing sont refusés.

Sur jeu vide puis avec une observation de 2020, le processus rend 0. Le test bloque le second REFRESH, lance un deuxième processus qui rend 0 avec skipped_busy, puis avance la collecte de neuf heures avant le contrôle des agrégats. Le premier processus signale 32 400 secondes de retard et rend 2. Le passage suivant rend 0. La révocation de MAINTAIN sur la seconde vue produit une erreur ciblée et un code 2.

Vérification statique des unités uniquement. Installation, lancement par systemd, prepare et publish relèvent de la mise en ligne.
