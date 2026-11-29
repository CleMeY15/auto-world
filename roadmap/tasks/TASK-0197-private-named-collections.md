# TASK-0197 — Conserver les modifications privées des collections nommées

P1 · Démo synthétique · Implémentation Codex · Acceptée sur le prototype V1 synthétique à `9f425b6b`. Base `origin/main@9efa8b25`.

## Parcours et critères

Dans « Mes listes », un ajout, un renommage ou un retrait peut réussir uniquement en mémoire si le stockage est plein ou refusé. Si un autre onglet écrit ou efface la même clé, la personne doit retrouver ses choix dans le premier onglet pendant sa session et la copie durable après rechargement. Le moteur commun dessert les recherches et les comparaisons. Les parcours et contrats livrés sont décrits dans [TASK-0108](TASK-0108-local-saved-searches.md), [TASK-0117](TASK-0117-saved-comparisons.md), [TASK-0118](TASK-0118-rename-saved-comparisons.md) et [TASK-0122](TASK-0122-rename-saved-searches.md).

- Dès qu’une modification réussit en mémoire, conserver toute la liste de cet onglet et sa raison de fonctionnement en mémoire. Une notification relit la clé et laisse ses octets intacts. Le changement d’octets invalide toujours l’annulation, le formulaire ou la confirmation fondée sur l’ancien instantané.
- Avant une mutation de la liste privée, relire la clé accessible. Une valeur corrompue ou future détectée rend la collection temporairement accessible en lecture seule. Quand une notification signale à nouveau une valeur valide ou absente, restaurer la vue privée. La réinitialisation confirmée d’octets corrompus reste soumise à leur égalité exacte. La réinitialisation d’une session efface uniquement la mémoire.
- La limite et la détection des doublons s’appliquent à la liste visible. Le choix de conserver la liste entière évite de fusionner deux sélections et permet au rechargement de reprendre le comportement habituel.
- L’état visible du store et les octets du stockage suffisent au diagnostic sur fixtures. Aucune donnée de collection n’est envoyée à un service ni ajoutée aux journaux.

## Preuves locales

Sur la base, les quatre premiers cas de régression échouaient sur les deux stores publics. Après notification, la liste privée « Privé, Mon choix » était remplacée par les trois entrées de B. Une action privée acceptait également un ajout après l’installation d’octets protégés.

Sur la source corrigée, 49 tests passent dans les trois fichiers unitaires des collections nommées, dont huit cas paramétrés ajoutés. Ils vérifient notamment l’absence de tentative d’écriture supplémentaire dans A, les octets de B au rechargement, le renommage et le retrait comme premières mutations privées, ainsi que le retour à la vue privée après corruption ou version future.

Le scénario de quota existant passe en Chromium sur le build web, avec deux onglets et les fixtures. L’écriture de B invalide la confirmation de A, qui continue d’afficher son choix et l’avertissement de session. Le rechargement fait apparaître le choix de B et disparaître l’avertissement. Contrôle des captures à 390 et 1440 px et vérification de débordement du harnais entre 320 et 1440 px. Le serveur de test web a utilisé le port libre 3197 car le port API habituel était occupé.

Lint, typage et build de `@auto-world/web` passent. La revue indépendante et les deux manifestes relèvent du coordinateur.

## Corrections après revue

La revue a reproduit trois pertes de protection. Un refus d’accès à l’hydratation empêchait de recevoir une notification après le retour de l’accès. Une confirmation de reset pouvait effacer la liste privée si B avait écrit avant la livraison de la notification. Enfin, un refus de suppression des octets corrompus pouvait rendre les mutations disponibles.

Le moteur réessaie d’obtenir le stockage après un refus. Avant de confirmer un reset de session, il relit la clé accessible et annule la confirmation si l’instantané a changé. Un échec de lecture ou de suppression conserve la protection d’une valeur déjà reconnue comme corrompue ou future.

Les six cas de régression, trois par collection, échouaient sur la version initiale et passent après correction. Les trois fichiers de tests ciblés donnent 55 réussites. Sur les modules compilés, une sonde associant le moteur corrigé et les décodeurs de #342 a également gardé intacts les octets d’une recherche de version `2.0000000000000001` et d’une comparaison de version `1.0000000000000001`. Après le retrait de la valeur distante, chaque onglet a retrouvé sa liste privée en état quota.

## Retour arrière

Revenir sur le commit de cette tâche, puis reconstruire le web. Les clés, formats et décodeurs existants permettent de relire directement les données durables. Aucune migration ou purge à exécuter. Le rechargement termine la session privée.

## Qualification sur main

Les 14 tests du stockage couvrent la liste privée des recherches et celle des comparaisons. L’écriture du second onglet conserve les modifications privées du premier, invalide sa confirmation et reste disponible après rechargement. Une variante locale en mémoire a aussi vérifié le refus d’écriture suivi d’une écriture distante valide. [Tests des collections](https://github.com/CleMeY15/auto-world/actions/runs/46226214254/job/141231757713)

Sur Chromium et WebKit, le parcours des comparaisons sous quota vérifie ces étapes dans deux onglets. Pour les recherches, les scénarios navigateur exercent séparément le quota et la notification distante. La CI compte 744 tests navigateur réussis et dix exclusions WebKit. Les quatre workflows du push ont réussi à la première tentative. [Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46226214254/job/141233105338) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46226214254/job/141233105457) · [Bilan du push](https://github.com/CleMeY15/auto-world/pull/343)
