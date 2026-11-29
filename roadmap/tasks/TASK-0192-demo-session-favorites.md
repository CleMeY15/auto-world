# TASK-0192 — Conserver les favoris de session après une écriture dans un autre onglet

P1 · Démo synthétique · Livraison en PR brouillon. Exécutant Codex gpt-6.2-astra, effort ultra. Branche `t3/retain-session-favorites-on-quota-error`, base intégrée `origin/main@3871f983`. Dépendance livrée par [TASK-0103](TASK-0103-synthetic-web-flow.md) et [PR152](https://github.com/CleMeY15/auto-world/pull/152).

## Parcours et critères

Une personne ajoute ou retire un favori dans A alors que le navigateur refuse l’écriture. Elle doit pouvoir poursuivre dans A, même si B enregistre ensuite une autre annonce. Le contrat des [favoris locaux](../../docs/decisions/ADR-0016-synthetic-web-flow.md) régit la clé, l’ordre, les limites et les messages.

- Reproduire la perte de l’ajout sur le store livré. Après notification, vérifier le choix et l’avertissement dans A, puis les seuls favoris écrits dans B et au rechargement.
- Conserver les retraits privés et leur annulation. Une notification seule ne doit provoquer aucune écriture.
- Avant une reprise sur action utilisateur, relire la clé et vérifier le schéma, l’ordre et le plafond de 100. Si la fusion dépasse le plafond, garder la session et préserver tous les octets distants.

## Livraison

Corriger le store de favoris partagé par les namespaces offline et prototype. Vérifier les points d’entrée publics et le parcours à deux onglets, puis lint, types et build web. La revue indépendante et la coordination de la jonction avec PR337 reviennent au coordinateur.

[Preuves, récupération et retour arrière](../../docs/validation/TASK-0192.md)
