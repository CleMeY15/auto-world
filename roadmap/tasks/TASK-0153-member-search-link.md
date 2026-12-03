# TASK-0153 — Copier le lien d’une recherche membre

Acceptée pour le prototype synthétique sur `main@dc7eb79e`. Les quatre workflows du push passent au premier essai. [Résultat final de PR 300](https://github.com/CleMeY15/auto-world/pull/300).

## Brief avant réalisation

P1, Share, web membre. Responsable applicatif Codex gpt-6.2-astra / ultra, checkout et branche task-0153-share-search. Base acceptée sur fixtures 7c7874e9 ([checkpoint PR298](https://github.com/CleMeY15/auto-world/pull/298)). Les lots fiche et CI peuvent avancer indépendamment. Le coordinateur attribue la revue indépendante, fixe l’ordre de fusion et accepte les contrôles de livraison. Budget inconnu.

## Critères et plan de validation

Depuis les résultats, y compris une recherche vide, copier sur demande un lien vers la première page avec la requête, les filtres et le tri appliqués. Les modifications de formulaire en attente restent privées. Réutiliser pageWindow/windowPath et les primitives du design system. Exclure curseur, historique, taille de page, mode HTML, fragment, session et favoris. Indiquer que l’accès membre est requis. Prévoir confirmation accessible, sélection manuelle si le presse-papiers échoue et lien natif sans JS. Sur erreur du lecteur, garder la reprise existante.

Tester le contrat d’URL et le parcours au clavier sur fixtures locales, avec une taille mobile et bureau, axe, captures et mesures de rendu. Exécuter en série lint, types, tests web, build privé et parcours navigateur. Contrats de référence : [UX](../../docs/PRODUCT_UX.md), [identité visuelle](../../DESIGN.md), [lecteur privé](../../docs/decisions/ADR-0037-private-postgres-catalog.md), [favoris](../../docs/decisions/ADR-0038-private-catalogue-favorites.md). Retour arrière par restauration du frontal. Aucune migration.

## Passation

Candidat validé localement sur fixtures, en attente de revue indépendante et de décision du coordinateur. [Contrôles, captures et limites](../../docs/validation/TASK-0153.md).
