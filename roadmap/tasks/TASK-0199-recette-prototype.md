# TASK-0199 — Essayer le parcours de recherche et de comparaison du prototype

P1 · [Livrable documentaire accepté sur `main@d7bec8ec`](https://github.com/CleMeY15/auto-world/pull/347#issuecomment-7261533295) · Prototype V1 synthétique isolé. Avis utilisateur en attente. Responsable produit et documentation, Codex gpt-6.2-astra, effort ultra. Branche `docs/task-0199-recette-prototype` sur `05358d7c`. Le [jalon d’utilisabilité](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md#v1-milestone-and-return-to-security) demande une démonstration et un avis utilisateur. Le [guide opérateur](../../docs/PROTOTYPE_WEB.md) documente le démarrage et la reprise. Il manque les manipulations et les points de contrôle pour la personne qui essaie le site.

## Dépendances et portée

Le [parcours persistant](https://github.com/CleMeY15/auto-world/pull/229#issuecomment-6730265143) et la [gestion des favoris](https://github.com/CleMeY15/auto-world/pull/345#issuecomment-7260596561) sont acceptés. La passation sur main ne nomme aucun lot produit prêt après TASK-0198. Les PR ouvertes à la sélection concernent d’autres voies. Les écrans, les services et les tests de parcours existent déjà. La livraison porte sur un guide français relié au runbook et sur deux captures synthétiques issues de la validation du push produit.

## Acceptation et plan

1. Indiquer comment reconnaître le prototype persistant, qui démarre le projet et comment le retrouver sans effacer ses données.
2. Guider une recherche reproductible, la lecture d’une fiche, une comparaison et la réouverture des éléments enregistrés. Donner des résultats observables et un chemin de reprise si les données ou le stockage sont indisponibles.
3. Présenter les limites de la démonstration et recueillir l’avis de la personne par parcours. Distinguer la livraison du guide de la décision humaine sur le jalon.
4. Confronter les libellés et critères aux sources et aux fixtures, vérifier les liens, les captures et leur provenance, puis faire relire le guide dans un contexte Codex distinct. Valider les workflows de tête et du push. [Validation](../../docs/validation/TASK-0199.md).

Le checkout du responsable suffit. Les images retenues proviennent du reçu existant et les ports d’un autre projet ne sont pas utilisés. Coût inconnu. Réévaluer après deux échecs identiques. Risque principal : donner une consigne qui confonde listes du navigateur et données du projet. Retour arrière par retrait du guide et de ses liens.
