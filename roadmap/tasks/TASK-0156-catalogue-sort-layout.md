# TASK-0156 — Lire le tri du catalogue à 320 px

## Brief / Definition of Ready

- Branche `codex/task-0156-catalogue-sort-layout`, base acceptée `7c7874e9`. Le sélecteur, son formulaire GET et la pagination de TASK-0152 sont présents sur cette base. Aucun besoin des contrôles de partage en cours.
- Responsable de réalisation : Codex GPT-6.2-astra, effort ultra. Le parent coordonne la revue, la CI et le suivi global. Risque local de régression visuelle et clavier.
- Parcours : depuis les résultats filtrés, lire le choix courant, choisir un autre ordre au clavier puis appliquer ; conserver les critères et revenir à la première page, y compris sans JavaScript.
- Périmètre : présentation de SortResults et de ses règles CSS, test ciblé et preuves propres à cette tâche. Les états de chargement, indisponibilité et absence de résultats appartiennent à la page qui monte le contrôle uniquement avec des résultats.
- Contrats : [parcours privé et pagination](TASK-0152-catalogue-pagination.md), [conception](../../DESIGN.md), [UX](../../docs/PRODUCT_UX.md), [DoD](../../docs/DEFINITION_OF_DONE.md) et valeurs de tri dans `apps/web/src/catalogue/filters.ts`.

## Plan et acceptation

1. Reproduire avec le contrôle existant et des données synthétiques. Capturer le choix long à 320 px avec texte à 200 % et la disposition à taille normale sur ordinateur.
2. Rendre le libellé lisible intégralement avant soumission, avec cibles accessibles et sans débordement horizontal. Garder un seul rang compact sur grand écran.
3. Vérifier le défaut avec un contrôle de géométrie et inspecter les pixels avant/après. Vérifier le GET au clavier sans JavaScript et les critères transmis.
4. Publier une PR brouillon avec les [preuves locales](../../docs/validation/TASK-0156.md). CI et revue indépendantes restent à la charge du parent.

Utiliser uniquement les sorties du checkout et des fixtures isolées ; aucun déploiement. Budget local limité au parcours affecté ; revoir le diagnostic après deux essais identiques. Retour arrière par revert de la modification de présentation, sans migration.

## Acceptation sur main

Acceptée pour le prototype synthétique sur `72717172`, arbre `8053f87f` identique à la source. Les quatre workflows du push ont réussi à leur première tentative. Les captures montrent le libellé complet et le bouton sur deux rangées en texte agrandi, et sur une seule rangée à la taille habituelle sur bureau. [Bilan de la PR](https://github.com/CleMeY15/auto-world/pull/303) · [Captures du push](https://github.com/CleMeY15/auto-world/actions/runs/46181377530/artifacts/15278870680).
