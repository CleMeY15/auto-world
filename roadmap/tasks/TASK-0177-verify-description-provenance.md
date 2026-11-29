# TASK-0177 — Comparer les déclarations synthétiques

Priorité P1 · Parcours Verify · Responsable web · Validation locale et revue de provenance effectuées, intégration en attente.

## Objectif et dépendances

Depuis la fiche de publication, identifier les champs qui diffèrent entre une déclaration choisie et la description affichée, avec la date et l’origine de chacune. La base `13f84bb7` contient les descriptions synthétiques de TASK-0107, l’historique de TASK-0110, le profil persistant de TASK-0119 et l’historique de prix et de kilométrage. Le filtre de dates de la [PR 311](https://github.com/CleMeY15/auto-world/pull/311) suit une branche distincte. [Contrat de description V2](../../docs/decisions/ADR-0020-synthetic-listing-description-v2.md) · [Taxonomie](../../packages/vehicle-taxonomy/src/types.ts).

## Parcours et critères

- Ouvrir la fiche depuis les résultats de la démo. Dans « Déclarations synthétiques », repérer la description affichée puis déplier la comparaison d’une déclaration choisie, au clavier ou au toucher.
- Identifier la description par son `evidenceId`. Afficher les dates UTC et les valeurs résolues via le catalogue de la réponse, sa release et l’attribution de chaque déclaration. Distinguer à l’écran les origines d’une même release et conserver le même libellé pour deux déclarations issues de la même origine. Comparer séparément les identités de marque et de modèle et la valeur de l’année.
- Conserver les déclarations répétées et expliquer l’égalité des instants. En cas d’omission, permettre la lecture de chaque déclaration historique. En cas de catalogue ou de valeur non résolus, garder la capture lisible et expliquer la comparaison indisponible.
- Replier, revenir aux résultats et retrouver le focus. Réutiliser le dépliage natif, les styles partagés et les états de chargement, erreur et hors connexion de la fiche.

## Vérification et exploitation

Tests unitaires ciblés, parcours navigateur sur les données de démo, vérification du profil persistant contre ses fixtures, contrôle clavier/axe et inspection des captures mobile et bureau. [Preuve locale](../../docs/validation/TASK-0177.md).

La comparaison s’effectue en mémoire sur la réponse déjà validée. La télémétrie de lecture de fiche existante reste applicable. Aucun appel au dépliage, aucune écriture de données. Un revert du lot suffit au retour arrière.
