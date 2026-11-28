# TASK-0160 — Comparer les annonces favorites du catalogue membre

P1 · Prototype synthétique · Responsable : développement web. Acceptée sur le prototype synthétique après qualification du push.

## Objectif et parcours

Les objectifs Compare et Garage de ROADMAP prévoient de rapprocher plusieurs véhicules enregistrés. Cette tranche permet au membre de sélectionner deux ou trois de ses favoris et de comparer leurs caractéristiques publiées. Elle dépend des [Favoris TASK-0151](TASK-0151-catalogue-favorites.md) acceptés sur main et reprend les principes de [TASK-0116](TASK-0116-comparison-differences.md). Base de travail : `origin/main@7c7874e9`, après PR298.

## Critères d’acceptation

- Dans Favoris, sélectionner deux ou trois annonces disponibles. Garder le choix dans la vue. Relire les fiches via le lecteur admis et vérifier la portée de session avant de présenter le tableau.
- Aligner les prix EUR en centimes, l’année, la distance en kilomètres et l’énergie. Distinguer les annonces de même nom par leur numéro. Conserver les inconnues et les qualifications de prix. Indiquer par du texte les différences constatées et les lignes incomplètes.
- Pendant la relecture, remplacer les anciennes lignes et actions par l’état de chargement. Si une fiche est retirée ou illisible, ou si la session change, écarter le tableau entier et permettre de rouvrir les favoris. La fermeture annule la lecture en cours.
- Retrouver la liste des favoris relue, puis la page de recherche avec les mêmes critères, tri, curseur et historique de pagination. Les règles de suspension de l’onglet de TASK-0151 s’appliquent.
- Contrats : PRODUCT_UX, DEFINITION_OF_DONE, ADR-0037 (admission) et ADR-0038 (portée de session). Le stockage reste celui des favoris de TASK-0151.

## Validation et livraison

Lint, types et build du web privé, parcours navigateur combiné sur fixtures, refus et révocation ciblés, inspection mobile et bureau. [Résultats, captures et rollback](../../docs/validation/TASK-0160.md). Périmètre local uniquement.

La comparaison des favoris de TASK-0160 est acceptée sur fixtures sur `main@048e9109`, arbre `9d9e2b32`. Les quatre workflows ont réussi à la première tentative. La CI compte 710 parcours UI réussis et dix exclusions. Le catalogue privé compte 41 contrôles, dont la comparaison sur Chromium mobile (LCP 72 ms, CLS nul). Le prototype persistant a réussi ses dix phases. [CI du push](https://github.com/CleMeY15/auto-world/actions/runs/46189076441) · [Catalogue privé](https://github.com/CleMeY15/auto-world/actions/runs/46189076482/artifacts/15281176878) · [PR 306](https://github.com/CleMeY15/auto-world/pull/306).
