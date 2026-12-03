# TASK-0213 · Recette synthétique du catalogue privé

Branche de développement issue de `8b7a22733f0fe79f4f5a6e823ea5cc379de349d8`. Auteur GPT-6.2 Astra, Codex direct VPS. La revue indépendante et la recette hébergée relèvent du pilote.

## Parcours Le Parking

Les deux annonces, leurs caractéristiques et l’illustration sont synthétiques. Playwright intercepte la photo en mémoire et bloque toute autre destination externe. La fiche de la Peugeot montre le prix précédent, la mention sponsorisée et un vendeur contenant des chevrons littéraux. Le contrôle vérifie la destination primaire, la fiche secondaire, la navigation clavier, le décodage de la photo, l’ancienne URL après indisponibilité, la disparition du lien de découverte et une comparaison entre sources.

| État | 390 px | 1 440 px |
| --- | --- | --- |
| Liste | [Capture mobile](TASK-0213-captures/390-liste.png) | [Capture bureau](TASK-0213-captures/1440-liste.png) |
| Fiche avec photo | [Capture mobile](TASK-0213-captures/390-photo.png) | [Capture bureau](TASK-0213-captures/1440-photo.png) |
| Fiche sans photo | [Capture mobile](TASK-0213-captures/390-sans-photo.png) | [Capture bureau](TASK-0213-captures/1440-sans-photo.png) |
| Lecteur indisponible | [Capture mobile](TASK-0213-captures/390-erreur.png) | [Capture bureau](TASK-0213-captures/1440-erreur.png) |

Chromium et WebKit ont exercé les quatre états aux deux largeurs. Inspection des captures, absence de débordement horizontal et zéro violation axe sur les règles WCAG 2 A/AA et 2.1 AA sélectionnées. Sur les huit mesures Chromium locales, LCP maximal 84 ms et CLS maximal 0,033 (arrondi supérieur). Budgets du test : LCP inférieur à 2 500 ms et CLS au plus 0,1. Ces mesures portent sur le build privé local et la fixture interceptée.

## Reproduction depuis la racine

```sh
pnpm install --frozen-lockfile
pnpm --filter @auto-world/source-registry --filter @auto-world/web lint
pnpm --filter @auto-world/source-registry --filter @auto-world/web typecheck
pnpm --filter @auto-world/source-registry test
pnpm --filter @auto-world/web test
NEXT_PUBLIC_PRIVATE_WEB=1 NEXT_TELEMETRY_DISABLED=1 pnpm exec turbo run build --filter=@auto-world/web
NODE_ENV=production NEXT_PUBLIC_PRIVATE_WEB=1 node apps/web/test/leparking-browser.mjs
NEXT_PUBLIC_PRIVATE_WEB=1 node apps/web/test/private-catalog-browser.mjs
```

Le build construit les sept paquets du graphe web. Lint et typecheck réussis. Les suites comptent 278 tests web et 85 tests du registre réussis. La matrice historique du catalogue s’exécute sans modification. Les captures historiques restent dans le répertoire de résultats local.

```sh
export AUTOFIND_TEST_POSTGRES_IMAGE=sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675
/usr/bin/python3 -m unittest discover -s services/private-catalog
base_reader=$(mktemp)
git show 8b7a22733f0fe79f4f5a6e823ea5cc379de349d8:services/private-catalog/catalog_reader.py > "$base_reader"
/usr/bin/python3 services/private-catalog/compare_leboncoin.py "$base_reader"
rm "$base_reader"
```

Les sept tests du lecteur passent. PostgreSQL 17 utilise un conteneur éphémère sans réseau, un socket temporaire et sa propre base. Les assertions portent sur l’ordre à égalité, les valeurs inconnues, les recherches accentuées, les bornes, le filtre photo et la révocation de SELECT. Le comparateur rejoue le lecteur de base et celui de la PR sur exactement les mêmes lignes, horodatages et admissions : **154 réponses Leboncoin identiques**, statut et corps JSON compris. La base partagée, les annonces réelles, les services privés et le publisher sont hors de cette recette.

[Procédure d’activation et de retrait](../operations/PRIVATE_CATALOG_RELEASE.md#task-0213--activation-privée-de-le-parking)

## Tour de corrections 1 · 3 décembre 2026

Développement GPT-6.2 Astra via Codex direct VPS, après la revue de `222c7317`. Les contrôles utilisent exclusivement des annonces synthétiques.

| Défaut | Correction | Preuve |
| --- | --- | --- |
| B-1 | Migration 004, index de jointure, de tri et marque/prix. Tri et limite avant la projection de la galerie. Sonde sans ordre ni projection, abandon HTTP à 150 ms, requête SQL bornée à 100 ms. Cache positif du droit de 30 s avec vérification de l’échéance. | Plans PostgreSQL ci-dessous. Le test navigateur retient indéfiniment la réponse de sonde et vérifie que le document HTML Leboncoin reste utilisable. Le test Python vérifie la réutilisation puis la fermeture à échéance. |
| B-2 | Liens photo protégés, alphabet d’URL restreint, rejet des segments parents littéraux ou encodés. | Tests web et SQL de rejet, contrôle du nom accessible, de target et de rel sur les liens sortants. |
| I-3 | Options Le Parking indépendantes, comparaison des libellés repliés sans accents, recherche NFKD, trois formes L/D/T du lien, repli pays. | Le lecteur réel trouve ELECTRIQUE avec « Électrique » et une recherche sans accent, rend FR et accepte une URL T. Le test web accepte une URL D. |
| I-4 | Dates françaises avec time, prix inconnu, provenance dans les favoris et la comparaison, localisation sur carte, filtres absents masqués. | Chromium et WebKit vérifient les dates, le prix inconnu, les champs masqués et la comparaison après ajout depuis les deux fiches. |
| I-5 | Réexamen le 3 décembre 2027, rétention de 30 jours. | Test du registre en juin 2027 et à échéance. Procédure de renouvellement et SQL de surveillance dans le guide de mise en ligne. |
| I-6 | Schéma réel, erreurs du droit testé via Node depuis Python, curseurs croisés, URLs forgées et contenu XSS, parcours de recherche, pagination et favoris. | Tests du lecteur, du registre, web et navigateur. Les captures de test sont temporaires. |
| M-7 | Un parcours de résultats accepte une seule source. | Rejet de `1,lp-AAAAAAAA`. Les favoris mixtes conservent leur propre mécanisme. |
| M-8 | La limite HTTP du streaming de liste est documentée. | Panne simulée sur liste (200 et bannière), sur détail (503) et sur sonde (lien absent). |

### PostgreSQL 17

`benchmark_leparking.py` crée un PostgreSQL jetable sans réseau, applique 001, 002, 004 et exerce le down et la réapplication de 004. Les copies de test 001/002 sont les fichiers SQL intégraux de la révision connecteur `323761fc6e84fd0c1cf835c7639b225449fc6dd7`, utilisés uniquement lorsque le checkout ne contient pas encore ces migrations. Le lecteur de la recette n’a que USAGE sur le schéma et SELECT sur la vue. Les plans sont produits avec `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` après ANALYZE. Les durées sont des temps d’exécution SQL locaux, hors transport, lancement de Node et rendu web.

La revue avant correction mesurait 1 071 ms pour la découverte, 1 045 ms pour la liste et 4 653 ms pour la recherche filtrée à 200 000 lignes. Pendant ce tour, une première mesure à un million a reproduit le parcours complet des observations pour la recherche filtrée (1 795 ms). L’index partiel marque/prix a permis la lecture ordonnée des seuls candidats à cette recherche.

Mesure finale sur 1 000 000 de listings, 20 000 pages de 50 annonces, 1 000 000 d’observations courantes et 100 000 historiques. Le curseur par défaut démarre après lp-00500000. La recherche combine Peugeot, 208, photos et prix croissant. Le plafond de 300 ms est une assertion pour chaque plan.

| Requête | Exécution (ms) | Blocs partagés trouvés / lus | Index du plan |
| --- | ---: | ---: | --- |
| default | 0.495 | 85 / 7 | catalog_observation_catalog_id, listing_pkey |
| km-asc | 0.404 | 95 / 13 | catalog_km_asc, listing_pkey |
| km-desc | 0.334 | 104 / 4 | catalog_km_desc, listing_pkey |
| observed-asc | 0.374 | 91 / 2 | catalog_listing_recent, catalog_observation_listing |
| observed-desc | 0.415 | 107 / 6 | catalog_observed_desc, catalog_observation_listing |
| price-asc | 1.094 | 51 / 57 | catalog_price_asc, listing_pkey |
| price-desc | 0.355 | 106 / 2 | catalog_price_desc, listing_pkey |
| year-asc | 1.091 | 70 / 38 | catalog_year_asc, listing_pkey |
| year-desc | 0.642 | 106 / 2 | catalog_year_desc, listing_pkey |
| presence | 0.328 | 5 / 3 | catalog_brand_price_desc, listing_pkey |
| cursor | 0.438 | 85 / 8 | catalog_observation_catalog_id, listing_pkey |
| filtered | 1.856 | 242 / 34 | catalog_brand_price, listing_pkey |

### Contrôles de ce tour

| Commande depuis la racine | Sortie |
| --- | --- |
| `pnpm install --offline --frozen-lockfile` | Done |
| `pnpm --filter @auto-world/source-registry --filter @auto-world/web lint` | Registre et web Done |
| `pnpm --filter @auto-world/source-registry --filter @auto-world/web typecheck` | Registre et web Done |
| `pnpm --filter @auto-world/web test` | 279 pass, 0 fail |
| `pnpm --filter @auto-world/source-registry test` | 85 pass, 0 fail |
| `/usr/bin/python3 -m unittest discover -s services/private-catalog` | Ran 9 tests, OK |
| `/usr/bin/python3 services/private-catalog/benchmark_leparking.py` | Douze plans, Ran 1 test, OK |
| `/usr/bin/python3 services/private-catalog/compare_leboncoin.py "$base_reader"` | 154 identical Leboncoin responses |
| `NEXT_PUBLIC_PRIVATE_WEB=1 NEXT_TELEMETRY_DISABLED=1 pnpm exec turbo run build --filter=@auto-world/web` | 7 successful, 7 total |
| `NODE_ENV=production NEXT_PUBLIC_PRIVATE_WEB=1 node apps/web/test/leparking-browser.mjs` | Chromium et WebKit OK à 390 et 1440 px, axe sans violation sur les états contrôlés, LCP maximum 208 ms, CLS maximum 0,033 |
| `NEXT_PUBLIC_PRIVATE_WEB=1 node apps/web/test/private-catalog-browser.mjs` | Matrice Leboncoin terminée, Chromium et WebKit mobile et bureau |

Pour les commandes Python, exporter le digest PostgreSQL local et extraire le lecteur de référence comme indiqué dans la section de reproduction ci-dessus. La recette hébergée et la qualification de la distribution réelle relèvent du pilote après fusion.

## Tour de corrections 2 · 3 décembre 2026

Révision relue `15c57ed1`. Développement GPT-6.2 Astra, effort élevé, Codex direct VPS. La branche intègre `main` à `cf7c4e7a` pour qualifier les sources 001 et 002 fusionnées. Les mesures portent sur des données synthétiques et la PR reste en brouillon pour arbitrage.

| Défaut | Correction | Mesure ou régression |
| --- | --- | --- |
| N-1 | Instantané courant indexé, booléens de lien et photo, recherche repliée et GIN pg_trgm. Limite SQL 1 000 ms, sonde 100 ms. | Ferrari 10–12 s → 3,229 ms ; recherche vide de résultats 10–11 s → 1,410 ms ; Électrique 6,5–7,4 s → 0,600 ms ; Peugeot + recherche + prix 3,9–5,3 s → 8,137 ms ; marque/modèle rare et année 2025 1,1 s → 0,573 ms. |
| N-2 | 004 crée les index en autocommit sur les projections. Une relance supprime les index invalides avant leur reconstruction. Le down utilise DROP INDEX CONCURRENTLY. | Le test garde un verrou de rédacteur sur listing et observation pendant up/down/up/up. Un échec réel de création UNIQUE laisse indisvalid=false ; après reprise il vaut true. |
| N-3 | Les listes proviennent des valeurs admissibles regroupées dans catalog_choices, avec contrôle de rétention. | Le lecteur propose Citroën pour Citroen, accepte Donkervoort, renvoie Citadine et élimine la boîte « - ». Chromium et WebKit soumettent Renault + Zoé + Citadine et vérifient le résultat unique et la source. |
| N-4 | Cache web de 30 s partagé par les vues d’un processus, incluant la requête en cours. | Deux vues Leboncoin successives affichent le lien avec un seul appel au lecteur. Après avance de 31 s le navigateur vérifie le retrait en panne. |
| N-5 | Repli NFKD et suppression des classes Unicode M dans le texte et les clés. | U+1AB0, hors du bloc U+0300–036F traité précédemment, et le é précomposé donnent le même texte en Python et SQL. |

### Banc PostgreSQL 17.11

Le générateur reprend la distribution asymétrique du relecteur avec la graine 0,42. Il produit 1 000 000 d’annonces, 2 500 527 observations et 500 133 annonces vues depuis moins de trente jours. Les tirages couvrent 60 jours, 30 % de photos absentes, 5 % d’hôtes refusés, les trois URL L/D/T et 1 % de liens invalides. Le curseur `lp-80000000` coupe l’espace des identifiants en deux. Le filtre combiné utilise Peugeot, M2, une photo, un plafond de 40 000 € et le prix croissant.

004 complète, installation de pg_trgm comprise : **55,0 s**. La projection occupe 320 339 968 octets de table et 461 201 408 octets d’index. Avec TOAST et les 212 992 octets de la projection des filtres, l’empreinte persistante totale est **781 778 944 octets (745,6 Mio)**. Le rafraîchissement concurrent des deux vues sur données stables dure **30,9 s**. Le pic temporaire, le WAL et la durée sous mutations soutenues restent à mesurer en exploitation. L’ancien 004 mesuré par le relecteur construisait 1,58 Go d’index en 36,6 s et bloquait les écritures. Un contrôle séparé a appliqué 001, 002, le SQL 003 de #373 à `07a8d865`, puis 004 up/down sur une base jetable avec un verrou de rédacteur maintenu pendant le up.

Les temps ci-dessous viennent de `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` sous le rôle lecteur, hors transport et rendu, sur un serveur jetable après chargement, ANALYZE et rafraîchissement. Chaque plan doit rester sous 300 ms. La variable `DUMP` accepte les noms des cas séparés par des virgules pour réimprimer les plans détaillés.

| Cas | Exécution (ms) | Lignes | Index du plan |
| --- | ---: | ---: | --- |
| default | 0.947 | 21 | current_identity |
| km-asc | 0.385 | 21 | current_km_asc |
| km-desc | 0.289 | 21 | current_km_desc |
| observed-asc | 0.152 | 21 | current_observed_asc |
| observed-desc | 0.237 | 21 | current_observed_desc |
| price-asc | 0.304 | 21 | current_price_asc |
| price-desc | 0.628 | 21 | current_price_desc |
| year-asc | 0.302 | 21 | current_year_asc |
| year-desc | 0.259 | 21 | current_year_desc |
| presence | 0.051 | 1 | Lecture séquentielle arrêtée à la première ligne |
| cursor-deep | 0.765 | 21 | current_identity |
| peugeot-search-price | 8.137 | 21 | current_price_asc |
| rare-brand-default | 10.657 | 21 | current_identity |
| rare-brand-km | 9.541 | 21 | current_km_asc |
| rare-brand-price | 3.552 | 21 | current_price_asc |
| brand+rare-model-price | 50.119 | 21 | current_price_asc |
| brand+rare-model-default | 45.229 | 21 | current_identity |
| q-rare-default | 3.229 | 21 | current_identity |
| q-nomatch-default | 1.410 | 0 | current_text |
| q-nomatch-price | 0.050 | 0 | current_text |
| photos-price-desc | 0.282 | 21 | current_price_desc |
| narrow-price-default | 5.868 | 21 | current_price_desc |
| narrow-price-km | 2.644 | 21 | current_price_desc |
| fuel-elec-default | 0.600 | 21 | current_fuel |
| yearMin2025-km | 3.321 | 21 | current_km_asc |
| nomatch-brand | 0.909 | 0 | current_brand_model |
| brand-model-year | 0.573 | 3 | current_brand_model |

### Contrôles sur le VPS

Pour Python, exporter `AUTOFIND_TEST_POSTGRES_IMAGE=sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675`. Les conteneurs utilisent un socket local, avec réseau désactivé. Les commandes de build et navigateur utilisent la configuration privée sur fixtures.

| Commande depuis la racine | Sortie |
| --- | --- |
| `pnpm install --offline --frozen-lockfile` | Done |
| `pnpm --filter @auto-world/source-registry --filter @auto-world/web lint` | Done × 2 |
| `pnpm --filter @auto-world/source-registry --filter @auto-world/web typecheck` | Done × 2 |
| `pnpm --filter @auto-world/web test` | 279 pass, 0 fail |
| `pnpm --filter @auto-world/source-registry test` | 86 pass, 0 fail |
| `/usr/bin/python3 -m unittest discover -s services/private-catalog` | Ran 9 tests, OK |
| `/usr/bin/python3 services/private-catalog/benchmark_leparking.py` | 27 plans sous 300 ms, Ran 1 test, OK |
| `git show 8b7a22733f0fe79f4f5a6e823ea5cc379de349d8:services/private-catalog/catalog_reader.py > /tmp/213base.py` puis `/usr/bin/python3 services/private-catalog/compare_leboncoin.py /tmp/213base.py` | 154 identical Leboncoin responses |
| `NEXT_PUBLIC_PRIVATE_WEB=1 NEXT_TELEMETRY_DISABLED=1 pnpm exec turbo run build --filter=@auto-world/web` | 7 successful, 7 total |
| `NODE_ENV=production NEXT_PUBLIC_PRIVATE_WEB=1 node apps/web/test/leparking-browser.mjs` | Chromium et WebKit, 390 et 1440 px, 4 parcours OK, axe sans violation sur les états contrôlés. LCP Chromium max 92 ms, CLS max 0,033. |
| `NEXT_PUBLIC_PRIVATE_WEB=1 node apps/web/test/private-catalog-browser.mjs` | 70 contrôles, Chromium et WebKit mobile et bureau, sortie 0. Le premier passage a expiré en attendant le bouton Favori pendant la reconstruction du web. La reprise sur le build figé a terminé les quatre parcours. |

[Procédure d’activation, rafraîchissement et retrait](../operations/PRIVATE_CATALOG_RELEASE.md#migration-004-et-surveillance)
