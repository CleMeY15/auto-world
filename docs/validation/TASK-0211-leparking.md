# TASK-0211 — Preuves de validation

Exécution du 2 décembre 2026 par GPT-6.2 Astra, Codex direct VPS. Base `origin/main` à `a015cf9c9af29c7248d48d1c6b675723376a1706`.

Depuis `connectors/leparking`, environnement virtuel temporaire actif (Ruff 0.17.6 et mypy 2.4.1).

```console
$ ruff check --no-cache .
All checks passed!
$ mypy --check-untyped-defs --ignore-missing-imports --cache-dir=/tmp/aw0211-mypy .
Success: no issues found in 6 source files
$ python -m compileall -q .
$ python -m unittest -v test_connector
Ran 6 tests in 0.013s
OK
$ PG_TEST_IMAGE=sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675 bash test-postgres.sh
Ran 2 tests in 2.864s
OK
```

Le corpus synthétique couvre le prix absent, les doublons, les contradictions, les cartes masquées, les résultats vides, les identifiants /tools/, le refus de chemins non autorisés, les 403/429 et le défi HTTP 200. Le test des reprises compte trois réponses 503 archivées pour trois tentatives. Le test de pagination utilise le formulaire simulé et tronque les observations au budget restant.

Le test PostgreSQL rejoue le même reçu deux fois et compare cinq cardinalités (run, page, observation, état courant, quota), toutes égales à 1. Le prix inconnu est SQL NULL. À 800 000 clés mensuelles, une annonce déjà comptée peut changer. Un lot mixte avec une nouvelle clé est refusé en entier. La vue conserve le prix précédemment accepté. Le test applique le down et vérifie la disparition du schéma. Un second scénario exécute les trois commandes via un rôle LOGIN limité et un service libpq privé. Le conteneur utilise `--network none` et un socket temporaire. Aucun conteneur étiqueté TASK-0211 ne subsiste après validation.

Depuis la racine du dépôt.

```console
$ pnpm --filter @auto-world/source-registry lint
$ pnpm --filter @auto-world/source-registry typecheck
$ pnpm --filter @auto-world/source-registry test
1..85
# tests 85
# pass 85
# fail 0
# skipped 0
```

La commande de test compile également les paquets vehicle-schema et source-registry.

**Référence réelle et limite.** Le parseur a produit 26 identifiants distincts et zéro rejet sur la page locale fournie. Trois requêtes de vérification ont été effectuées. Le GET avec `?page=2` renvoie HTTP 200 mais affiche la page 1. Deux lectures de scripts publics ont permis d’identifier la commande de rechargement. Le chemin de pagination par formulaire est testé hors réseau uniquement. Le pilote doit confirmer sa réponse réelle avant le lot de 5 000. Le connecteur arrête une pagination qui renvoie un numéro différent. Aucune annonce réelle dans Git, aucune écriture dans la base partagée, aucune mise en service.
