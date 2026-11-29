# TASK-0189 — Distinguer les instants de preuve dans le comparateur

P1 · Démonstration synthétique · En revue. Responsable de réalisation : application web, Codex gpt-6.2-astra (ultra). Branche `fix/task-0189-comparison-proof-utc` issue de `main@29222299`.

## Contrat et parcours

Depuis les résultats, sélectionner deux publications et ouvrir le tableau. Depuis le lien généré, charger les publications puis relire le tableau. Chaque cellule de prix ou de kilométrage affiche le `observedAt` de son propre `evidenceId`. La déclaration affiche son `capturedAt` et la lecture son `dataAsOf`. Une valeur indisponible conserve son libellé sans date de substitution. [Comparaison, TASK-0109](TASK-0109-synthetic-publication-compare.md) · [Historique UTC, TASK-0110](TASK-0110-synthetic-observation-history.md).

## Plan et acceptation

Réutiliser le format UTC de l’historique dans les trois rendus qui arrondissaient à la minute. Vérifier le texte visible et la valeur machine de deux preuves séparées de 300 ms à minuit UTC, par sélection puis par lien, à Los Angeles sur mobile et à Paris sur bureau. Vérifier la lisibilité et le coût de formatage à l’ouverture. Examiner les en-têtes et liens de fiche de la [PR 325](https://github.com/CleMeY15/auto-world/pull/325).

## Exploitation et retour arrière

La modification porte sur le texte des balises HTML `time`. Elle réutilise les données V2 déjà chargées. Revenir au commit parent par réversion du commit de la tâche suffit : le stockage, les services et les contrats de données sont inchangés.

## Preuve synthétique locale

Sur la base initiale, le test Chromium à Los Angeles lit « 19 nov. 2026, 16:00 » pour `2026-11-20T00:00:01.400Z`. Après correction, les deux parcours affichent le 20 novembre, avec `00:00:01,400 UTC` pour le prix, `00:00:01,700 UTC` pour le kilométrage, `00:00:00,125 UTC` pour la déclaration et `00:00:03 UTC` pour la lecture. Le prix absent de la seconde publication reste « Prix non disponible ».

Chromium et WebKit, sur fixtures V2 : quatre parcours paramétrés (390 px à Los Angeles, 1440 px à Paris) et deux exécutions du contrôle de formatage à l’ouverture. Les assertions vérifient le texte, l’attribut `datetime`, la visibilité de la preuve après défilement, le débordement de page et l’audit axe existant. Lint ciblé, typage et build web vérifiés. [Capture mobile par sélection](../../docs/validation/TASK-0189/mobile-selection.png) · [Capture bureau par lien](../../docs/validation/TASK-0189/desktop-link.png).
