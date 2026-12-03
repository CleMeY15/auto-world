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
