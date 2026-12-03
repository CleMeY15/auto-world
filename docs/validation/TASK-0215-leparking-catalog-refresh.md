# TASK-0215 · Validation du minuteur catalogue

Tour de corrections 1, GPT-6.2 Astra via Codex direct VPS. Base #374 intégrée. Commandes exécutées depuis `connectors/leparking` avec le venv du connecteur.

| Commande | Sortie |
| --- | --- |
| `ruff check .` | All checks passed! |
| `mypy --check-untyped-defs --ignore-missing-imports .` | Success: no issues found in 14 source files |
| `python -m unittest -v test_connector test_full_listing test_regressions test_model_split test_refresh_postgres.ReleaseContract` | Ran 33 tests, OK |
| `PG_TEST_IMAGE=sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675 bash test-postgres.sh` | 10 tests, OK, puis 3 tests, OK. Refus attendu de 004.down, puis retrait ordonné réussi. |
| `systemd-analyze --user verify systemd/aw-leparking-catalog-refresh.{service,timer}` | Code 0 |
| `systemd-analyze --user security --offline=true systemd/aw-leparking-catalog-refresh.service` | Overall exposure level: 7.8 EXPOSED |

Le conteneur PostgreSQL 17 utilise un socket privé et le réseau désactivé. Les migrations couvrent 001 à 005, le rejeu de 005, ses révocations et la conservation des index après refus du retrait prématuré de 004.

Le scénario suspend le second REFRESH. Une connexion indépendante acquiert le verrou transactionnel du quota et valide une observation avec le véritable `storage.save()`. Le lecteur mesure 32 400 secondes de retard sur le passage concurrent ignoré et sur le passage initial. Le seuil personnalisé de 10 h autorise le passage concurrent. La révocation de MAINTAIN simule un échec isolé, puis un échec avec 9 h de retard. Le scénario vérifie aussi la collecte vide, la collecte ancienne à seuil personnalisé, les compteurs ANALYZE des deux vues, les arguments invalides, la perte de peuplement et la reprise par le propriétaire.

Vérification statique des unités. La mise en service et la revue indépendante du nouveau SHA restent à effectuer.
