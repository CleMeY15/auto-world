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

## Tour de corrections 1

Base relue `031c94d005de42d607ff94457aed2c8ada910869`, verdict Gemini 4 Carbon CHANGES_REQUESTED. Implémentation GPT-6.2 Astra, Codex direct VPS. Pour reproduire la phase rouge, extraire la base avec `git archive` dans un répertoire temporaire, y copier les modules de test de ce tour puis exécuter les mêmes commandes. Résultats avant correction : 20 tests unitaires, 10 échecs et 6 erreurs (sous-tests inclus) ; le rejeu PostgreSQL du lot ancien lève `archive_run_missing` ; le test du registre attend `full_reconciliation` et lit `explicit_tombstone`.

| Défaut | Correction et preuve |
| --- | --- |
| B1 | SHA-256 et identifiants par recherche, budget distinct sur tout le lot, borne de pages. Tests de corps identique, sélection 2 avec mêmes ID, page vide avec ou sans sélection, poursuite de l’autre recherche, alias de l’amorce, lien GET rétrograde ou discontinu et plafond. |
| I1 | Lecture du formulaire avant retrait des éléments masqués. Test du champ additionnel transmis au POST et de la racine HTML masquée. |
| I2 | Marqueurs partagés. Une carte « Access denied » reste importable, un 503 avec cf-turnstile arrête la collecte en une requête. |
| I3 | Purge au démarrage de collect, reçus avant corps sans référence. Tests de corps partagé, de rejeu de fichiers expirés, de clôture d’un run interrompu et de préservation du statut complete. |
| M1 | Les deux exceptions de transfert rejouent la requête ; un certificat invalide produit tls_error au premier essai. |
| M2 | Une liste de quatre spécifications fait rejeter la carte et un C0 dans le titre disparaît du résultat. |
| M3 | La révision désactivée déclare full_reconciliation, vérifiée par le parseur et le test du registre. ADR-0045 conserve les annonces absentes. |

Contrôles supplémentaires : rôle lecteur autorisé sur catalogue et refusé sur les quatre tables privées demandées ; rejeu t2 puis t1 avec vérification des deux dates, du prix et de la page courante ; verrou de session détenu par une autre connexion provoquant collector_busy ; refus de .git, lien symbolique et répertoire 0755 ; contrôle de la déclaration positive et négative.

Depuis `connectors/leparking` avec l’environnement virtuel actif :

```console
$ ruff check --no-cache .
All checks passed!
$ mypy --check-untyped-defs --ignore-missing-imports --cache-dir=/tmp/aw0211-mypy .
Success: no issues found in 7 source files
$ python -m compileall -q .
$ python -m unittest -q test_connector test_regressions
Ran 20 tests in 0.042s
OK
$ PG_TEST_IMAGE=sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675 bash test-postgres.sh
Ran 2 tests in 2.903s
OK
$ docker ps -a --filter label=autoworld.task=TASK-0211 --format '{{.Names}}'
```

Depuis la racine : `pnpm --filter @auto-world/source-registry lint` et `typecheck` sortent avec 0 ; `pnpm --filter @auto-world/source-registry test` compile les paquets et rapporte 85 réussites, 0 échec et 0 exclusion.

La capture HTML locale donne 26 annonces, 0 rejet et une cible POST de page 2 avec les champs ajax, reload et tab. L’hypothèse de mise à jour des deux valeurs cur_page est documentée dans le README. Aucun accès réseau au site ni à la base partagée pendant ce tour. Le POST réel et la revue indépendante de la nouvelle tête restent ouverts.

## Tour 3 et exploitation réelle du 2 décembre 2026

Pilote : Claude Opus 5.5 via Claude Code. Revue du tour 3 : Gemini 4 Carbon via Antigravity, verdict APPROVE à `24802940`, sans défaut.

**Correction `24802940`.** Les pages servies en réponse au POST de rechargement déclarent `var tabs = [];`, alors que la page 1 en GET porte l'onglet actif. Le collecteur refusait donc la page 3 (`partial_pagination`). L'onglet actif est reconstruit depuis `context` avec les clés de la page 1. Tout autre `tabs` non conforme reste refusé. Le test `test_reload_reply_with_empty_tabs` couvre ce cas, et la fiche archivée réelle de la page 2 produit la cible de la page 3 hors ligne. 21 tests unitaires, ruff, mypy et `test-postgres.sh` passent.

**Installation.** Le schéma `aw_leparking` et les rôles `aw_leparking_writer` et `aw_leparking_reader` ont été créés dans la base `autoworld` du VPS, en une transaction, avec les privilèges du README. Les fichiers libpq sont privés et hors dépôt. Le script d'installation a d'abord été exécuté sur un PostgreSQL 17 jetable.

**Exécutions réelles.** Collecte HTTP `Fetcher` en série, délai de 1,5 s plus gigue, sans proxy ni navigateur. Toutes les réponses ont été HTTP 200, sans défi.

| Exécution | Révision | Requêtes | Annonces distinctes | Statut |
|---|---|---:|---:|---|
| Essai de pagination, 1 recherche, plafond 30 | `166b4199` | 2 | 30 | `limit_reached` |
| Lot 5 000, 8 recherches | `166b4199` | 16 | 387 nouvelles | `partial_pagination` (page 3 refusée, corrigé par `24802940`) |
| Contrôle de pagination, 1 recherche, plafond 110 | `24802940` | 5 | 110 sur 5 pages, 0 doublon entre pages | `limit_reached` |
| Lot 5 000, 10 recherches dont 3 atteintes | `24802940` | 201 | 5 000, dont 4 844 nouvelles, 0 rejet | `repeated_page` |

Le lot de 5 000 a lu 81 pages pour deux recherches et 39 pour la troisième, puis a atteint le plafond. Dans les deux premières recherches, la page 81 reprenait les annonces de la page 80. Le garde-fou a arrêté ces recherches et la collecte a continué avec la suivante. Le site semble borner une recherche à environ 80 pages, soit environ 2 000 annonces.

**État de la base après les exécutions.** 5 371 annonces distinctes, 5 371 identifiants décomptés pour le mois UTC sur 800 000. Sur l'état courant : prix inconnu 8, année inconnue 3, kilométrage inconnu 1. Le pays n'est renseigné sur aucune annonce : le repère pays des cartes réelles ne correspond pas au motif `flag-xx` du lecteur.

**Points ouverts.** Générer des recherches plus fines (marque, modèle, tranches de prix ou d'année) pour dépasser la limite d'environ 2 000 annonces par recherche. Corriger l'extraction du pays. Les deux défauts mineurs du tour 2 restent consignés : lien GET au-delà de la page 999999 et `--url` avec un numéro de page. L'affichage dans le catalogue en ligne relève d'une tâche distincte.
