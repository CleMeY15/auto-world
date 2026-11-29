# TASK-0190 — Garder les favoris comparables après « Réessayer »

P1 · Responsable web · Prototype synthétique · Validation locale, revue en attente. Base `origin/main@29222299`. La [comparaison TASK-0160](TASK-0160-favorite-comparison.md) et la [portée des favoris](../../docs/decisions/ADR-0038-private-catalogue-favorites.md) sont livrées sur cette base.

## Parcours et critères

Dans le catalogue membre, le lecteur répond 503 pour 100. Le membre coche 300 puis 200 et réessaie. La relecture de la collection complète remplace immédiatement liste et actions par le statut de chargement. Après confirmation de la session, le membre retrouve ses choix encore disponibles. Le tableau s’ouvre dans l’ordre 300, 200. La sélection appartient à la vue.

Une fiche sélectionnée qui passe en 404 ou en 503 sort du choix. Avec une seule fiche cochée, le bouton Comparer est désactivé. Si la portée change entre les fiches et la confirmation, le membre doit rouvrir ses favoris. Une réponse arrivée après suspension de l’onglet ne doit pas repeupler la liste.

## Preuves sur la route construite

Le scénario ciblé échoue sur le build de la base à la première vérification après le clic (300 décochée). Sur le build corrigé, le même scénario passe sur Chromium. Il retarde aussi une confirmation de session déjà admise, vérifie le chargement seul, suspend l’onglet puis libère la réponse. La liste reste démontée et la reprise dans une autre session ouvre des favoris vides.

```sh
pnpm install --offline --frozen-lockfile
pnpm --workspace-concurrency=1 --filter '@auto-world/web^...' build
pnpm --filter @auto-world/web lint
pnpm --filter @auto-world/web typecheck
pnpm --filter @auto-world/web exec tsc -p tsconfig.test.json
node --test apps/web/test/catalogue-favorites.test.mjs
NEXT_PUBLIC_PRIVATE_WEB=1 pnpm --filter @auto-world/web build
node apps/web/test/private-catalog-browser.mjs --favorite-retry
```

Lint, types, deux tests du contrat et build privé réussis. Le scénario utilise le serveur local et le lecteur sur socket du catalogue. Les captures montrent les lignes 200 et 300 cochées, 100 disponible et décochée, et le bouton Comparer actif. Sur téléphone, les commandes de la Clio passent sur une ligne supplémentaire. Sur bureau, elles restent alignées en bout de ligne. Aucun débordement horizontal ni violation axe détectée sur les règles testées.

| Chromium | Capture après relecture | LCP de la page | CLS |
| --- | --- | ---: | ---: |
| 390 × 844 | [Téléphone](../../docs/validation/artifacts/TASK-0190/chromium-mobile-favorite-retry.png) | 72 ms | 0 |
| 1280 × 900 | [Bureau](../../docs/validation/artifacts/TASK-0190/chromium-desktop-favorite-retry.png) | 76 ms | 0 |

[Mesures du scénario ciblé](../../docs/validation/artifacts/TASK-0190/checks.json)

## Reprise après une confirmation indisponible

Le scénario Chromium reproduit sur `587fdff4` la perte des choix lorsque la relecture des fiches aboutit mais que la confirmation de session renvoie 503. La carte 300 réapparaissait décochée au prochain succès. Le correctif garde les identifiants en mémoire pendant cette panne. Les cases et « Comparer » restent masqués. Après un nouveau clic sur « Réessayer » et une confirmation valide, le tableau retrouve les colonnes 300 puis 200. Un refus de session impose toujours de rouvrir les favoris.

Le build privé avec vérification des types, le lint ciblé et les deux parcours Chromium mobile et bureau passent après correction. Le cas supplémentaire de panne de confirmation s’exécute sur mobile.

## Jonction avec la PR 322

À `3c96e60`, [la PR 322](https://github.com/CleMeY15/auto-world/pull/322) lit et consomme un brouillon de session dans le même effet de `Entries`, après réception des lignes. Pour réconcilier les branches, réserver cette restauration au premier chargement. Au clic Réessayer, prendre exclusivement le choix courant de la vue et le filtrer par les lignes relues après le reçu de session. Dans les deux cas, conserver l’ordre des références candidates. Réserver la sauvegarde au départ d’une vue admise pour éviter d’enregistrer un choix pendant sa revalidation ou après refus.

La route reçue avec `?comparer=` ouvre directement `Comparison` et vérifie les références du lien dans la session du destinataire. Elle n’a pas à alimenter la sélection personnelle. À l’intégration, conserver les deux options ciblées du lanceur de fixtures et rejouer les parcours de restauration, de réception du lien et de réessai.

## Exploitation et rollback

Coût par réessai achevé côté lecteur : un POST vide supplémentaire à la route privée existante pour confirmer la portée. Le journal HTTP agrégé existant couvre ce contrôle. Les choix restent en mémoire React. Le rollback consiste à réverter le commit et reconstruire le web privé. Aucune migration de stockage.
