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

## Qualification de la source et mise à jour sur main

Les huit jobs de la source `75456cd8` ont réussi. Sur Chromium et WebKit, le scénario exercé à Los Angeles (390 px) et à Paris (1 440 px) ouvre une comparaison par sélection puis par lien et vérifie le texte UTC et le `datetime` de chaque observation. Les quatre passages ont réussi. Les deux suites comptent 730 réussites et 10 exclusions. L’arbre Git de la fusion de contrôle `adb4ad99` est identique à celui de la source. [Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46206930012/job/141173256756) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46206930012/job/141173256708)

L’actualisation sur `main@3871f983` conserve le composant du comparateur et son scénario navigateur à l’identique.

## Vérification avec les liens de fiche sur main

Les essais locaux portent sur `84c71569`, qui intègre `main@acd1d777` et les liens de fiche de TASK-0179. Le build web, le typage, le lint et les 232 tests unitaires web réussissent. Les 16 exécutions Playwright ciblées passent dès le premier essai, huit sur Chromium et huit sur WebKit.

À Los Angeles (390 × 900) et à Paris (1 440 × 900), chaque moteur affiche les mêmes heures UTC par sélection et par lien reçu. Le prix porte `00:00:01,400 UTC`, le kilométrage `00:00:01,700 UTC`, la déclaration `00:00:00,125 UTC` et la lecture `00:00:03 UTC`. Les attributs `datetime` correspondent aux quatre valeurs de la fixture V2. Sur les captures Chromium inspectées, les millisecondes restent lisibles dans la colonne mobile après défilement horizontal et les deux colonnes sont lisibles ensemble sur bureau. Le prix absent de la seconde publication reste « Prix non disponible », sans date.

Sur l’API locale de démonstration, chaque moteur a ouvert la fiche exacte de la colonne au clavier. Une seule lecture a chargé son historique de 16 600 puis 16 400 EUR. À la fermeture, le lien retrouve le focus et « Différences uniquement » reste coché. Le serveur Next.js et l’API ont utilisé un loopback dédié au test.

Un parcours complémentaire sur fixtures V2 a combiné les deux comportements sur Chromium mobile (390 × 844, Los Angeles). Entrée sur le lien de Publication 01 a ouvert `/demo#detail/lst_compare-1` et déclenché l’unique lecture de fiche. L’historique déplié affichait 32 000,01 EUR. Après fermeture, le focus est revenu au lien de Publication 01 sur `#compare`. Le texte et les attributs `datetime` du prix et du kilométrage correspondaient exactement à ceux d’avant ouverture. La cellule de prix absent de Publication 02 contenait toujours zéro élément `time`.
