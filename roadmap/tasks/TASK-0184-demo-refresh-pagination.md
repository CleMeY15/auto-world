# TASK-0184 — Continuer les résultats après une actualisation indisponible

P1 · Web · Revue et vérifications locales sur fixtures terminées. Intégration sur main en attente. Base intégrée `a2f73b3e`. Le parcours s’appuie sur la pagination V2/V3 et le tri de Résultats déjà présents sur cette base. [Contrat de recherche](../../docs/decisions/ADR-0013-demo-search-contract.md), [contrat des curseurs et erreurs HTTP](../../docs/decisions/ADR-0014-demo-search-api.md), [contrat du tri](TASK-0124-results-sort.md), [exigences UX](../../docs/PRODUCT_UX.md).

## Parcours et critères

Depuis `/demo`, chercher avec un budget, rester sur Résultats et actualiser une projection partielle ou périmée disposant d’une suite.

- Pendant la relecture, les cartes et les critères restent visibles. La liste annonce son activité et « Charger plus » est désactivé. Pendant une pagination, « Actualiser » est désactivé à son tour.
- Après un 503 de relecture, Tab atteint « Charger plus ». Entrée envoie les critères et le curseur de la projection acceptée. La page compatible s’ajoute une seule fois et la première nouvelle carte reçoit le focus en fin de liste.
- Après une relecture réussie, la première page remplace les cartes et donne son propre curseur. Si le serveur refuse ce curseur, la carte reste visible et le focus passe sur « Recommencer la recherche ». Entrée relance les mêmes critères depuis la première page.

## Reproduction et preuve

Sur le build initial de `a2f73b3e`, la recherche et son actualisation produisaient deux POST identiques. Après le 503, le test a attendu en vain le troisième POST pendant cinq secondes après Entrée sur « Charger plus ». Dans `createSearchPaginationV2`, `beginSearch()` avait effacé la page acceptée et `beginNext()` renvoyait `undefined`.

Deux cas de [demo-states.spec.ts](../../apps/web/test/ui/demo-states.spec.ts) ouvrent la véritable application Next et interceptent le catalogue et les POST V2. Le budget est de 37 500,50 € (`priceMaxMinor: 3750050`), le tri est `listing_asc`. Les petites pages synthétiques isolent la liaison du curseur à la requête et à la projection. Les fixtures réutilisent la même version et la même taxonomie. La page partielle et sa suite ont la même date à environ cinq secondes du présent. La page périmée a 75 secondes. Le remplacement a une date fraîche et un curseur distinct. Une promesse retient la relecture jusqu’aux assertions d’attente. Le refus du curseur est un HTTP 400 explicite du double de l’API.

| Parcours | POST attendus après la recherche initiale | Issue observée |
| --- | --- | --- |
| Partielle | Actualisation sans curseur → 503, puis mêmes critères + curseur A | Cartes à 26 000 et 27 000 €, fin de liste |
| Périmée | Actualisation sans curseur → remplacement, mêmes critères + curseur B → 400, reprise sans curseur | Carte à 28 000 € conservée pendant l’erreur, puis remplacée par celle à 29 000 € |

Six exécutions ciblées réussies sur build web de production local avec `AUTO_WORLD_DEMO=1` (Chromium 390 × 844 et 1440 × 900, WebKit 390 × 844). Pour sélectionner les deux cas dans la configuration habituelle, utiliser `pnpm --filter @auto-world/web test:ui demo-states.spec.ts -g 'paginates from the accepted refresh outcome'`. Build, typecheck et lint de `@auto-world/web` réussis. Les suites générales et l’acceptation sur main relèvent des contrôles d’intégration.

Planches inspectées, ligne du haut pour la projection partielle, ligne du bas pour la projection périmée. Chaque ligne montre l’attente, la récupération et l’issue. Le budget reste lisible, les boutons tiennent dans leur colonne et le contour du focus identifie la reprise. [Mobile](../../docs/validation/artifacts/TASK-0184/mobile.webp) · [Bureau](../../docs/validation/artifacts/TASK-0184/desktop.webp).

## Jonction avec TASK-0181 et retour arrière

Dans `DemoApp.runSearch`, seule la relecture de Résultats diffère `beginSearch()` jusqu’à l’acceptation. À la jonction avec [#327](https://github.com/CleMeY15/auto-world/pull/327) à `7e0454fc`, conserver son contrôle du hash à l’entrée, puis ses contrôles d’annulation, d’époque, de hash d’origine et de requête de tri après l’attente, **avant** de remplacer le paginateur. Le tri et les nouvelles recherches commencent toujours leur génération au départ. Dans `cancelSearchOnDeparture` de #327, le tri garde priorité pour retirer les anciens résultats. Une actualisation interrompue avec une page encore acceptée présente désormais un snapshot renseigné. L’exécution combinée appartient au coordinateur.

La revue a identifié un second cas de reprise. Si le serveur refuse le curseur, le paginateur conserve les cartes et marque ce curseur refusé pour la génération courante. Au retour d’une relance interrompue, cette marque permet de retrouver « Recommencer la recherche ». Une ancienne réponse ne peut ni ajouter une page pour le curseur refusé ni bloquer une nouvelle génération qui réutilise sa valeur. Le test unitaire exerce ces deux cas. Après ce correctif, le build web, le lint ciblé, les deux tests unitaires de pagination V2 et les deux parcours Chromium à 390 px ont réussi.

Le correctif réutilise les événements de recherche et de reprise existants. Il porte sur l’état en mémoire du client. Pour revenir au comportement précédent, révoquer ce commit et reconstruire le web. Aucune migration de stockage, de données ou de protocole.

## Vérification avec Mes listes sur le main de TASK-0183

Le commit `a0b10e88` intègre `main@46e2de32`, qui comprend la navigation de TASK-0181. Le build, le lint, le typage et les 232 tests unitaires du web ont réussi. Sur Chromium et WebKit, à 390 × 844 et 1440 × 900, six scénarios ont réussi dans chacune des quatre configurations dès le premier passage. Ils couvrent les deux issues de l’actualisation, les trois recherches interrompues par la navigation et la reprise d’une pagination interrompue par un lien partagé.

Après le 503, Entrée sur « Charger plus » envoie les critères du budget de 37 500,50 € et le curseur A. La carte à 27 000 € suit celle à 26 000 € et son bouton de détail reçoit le focus. Après un remplacement réussi, la continuation envoie le curseur B. Son refus en HTTP 400 conserve la carte à 28 000 € et focalise « Recommencer la recherche ». Une relance avec les mêmes critères affiche la carte à 29 000 €. Les captures mobile et bureau montrent le budget, la carte conservée et le contour de focus sur l’action de reprise.

Un parcours supplémentaire sur Chromium à 390 × 844 a vérifié l’aller-retour par « Mes listes » pendant l’actualisation de la page A. Seul le transport de cette actualisation était rendu non annulable. Après le départ de la page, son HTTP 200 a été livré et le client a lu le corps complet contenant la carte 03 et le curseur B. Le titre « Mes listes » a gardé le focus et l’historique ses quatre entrées. Précédent a restauré les résultats de A. Le troisième et dernier POST portait le curseur A, le tri initial et le budget de départ. La carte à 27 000 € a été ajoutée une seule fois. Ce parcours utilise le build Next.js et des réponses HTTP synthétiques locales.
