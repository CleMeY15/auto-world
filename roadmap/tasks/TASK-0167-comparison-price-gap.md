# TASK-0167 — Écart entre les prix observés

Acceptée sur le prototype synthétique à `main@a705f5e6` après les quatre workflows du push, dont la vérification des centimes et des devises. [CI](https://github.com/CleMeY15/auto-world/actions/runs/46204507095). Responsable : application web. Prototype synthétique sur la base `cc08d834`.

## Parcours et contrat

Depuis les résultats, sélectionner deux ou trois publications puis ouvrir « Comparer », ou charger une comparaison reçue. Dans la ligne « Prix observé », lire une seule fois l’écart entre le montant le plus bas et le plus haut. La table et les lectures acceptées sont celles de [TASK-0109](TASK-0109-synthetic-publication-compare.md) et [TASK-0113](TASK-0113-synthetic-comparison-links.md), livrées par les [PR 176](https://github.com/CleMeY15/auto-world/pull/176) et [184](https://github.com/CleMeY15/auto-world/pull/184).

Le modèle soustrait les extrêmes en unités mineures lorsque tous les prix observés sont disponibles dans la même devise. La table utilise le format monétaire des observations, y compris pour zéro. Un prix manquant garde le qualificatif « Incomplet », des devises distinctes « Non comparable ». Le filtre « Différences uniquement » continue de masquer les lignes identiques. Le calcul local réutilise les valeurs déjà chargées. Retour arrière par réversion du commit, sans migration.

## Vérification locale

- Les sept tests de `apps/web/test/demo-comparison.test.mjs` passent après compilation du projet de test. Le cas ciblé vérifie 100,01 € et 100,02 € dans les deux ordres (1 centime), trois prix dont les extrêmes ne sont pas aux deux bouts de la liste, l’égalité, une valeur manquante sur trois, deux devises et une sélection réduite à une publication.
- ESLint ciblé, typecheck web, build Next et `git diff --check` réussis.
- Dans la comparaison locale, les publications 01 et 02 affichent respectivement 16 400,00 € et 13 200,00 €. L’en-tête de ligne accessible contient « Prix observé », « Différences » et l’écart de 3 200,00 €. Le document mesure 390 et 1440 pixels CSS de large aux deux tailles testées. Le défilement horizontal sur mobile reste interne au tableau.
- Captures du navigateur après ouverture de la table : [mobile 390 × 844](../../docs/validation/TASK-0167/mobile.png) et [bureau 1440 × 900](../../docs/validation/TASK-0167/bureau.png).
