# TASK-0163 — Lire la publication de recherche synthétique

Responsable implémentation Codex gpt-6.2-astra / ultra, branche `t3/search-publication-diagnostic`, base intégrée `dc7eb79e`. Revue et livraison confiées au coordinateur. Dépendances livrées sur main pour le prototype isolé : stockage [0104](../../docs/validation/TASK-0104.md), projection [0105](../../docs/validation/TASK-0105.md), prototype persistant [0119](../../docs/validation/TASK-0119.md). Périmètre défini par [ADR-0028](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md) et [ADR-0030](../../docs/decisions/ADR-0030-prototype-search-projection.md).

## Plan et acceptation

1. Lire une fois la publication PostgreSQL avec le rôle API sur le projet de test existant du checkout. Réutiliser les conditions prototype/demo et la vérification de propriété et de port loopback.
2. Distinguer l’absence de publication d’une lecture en échec. Pour une publication, rendre l’index, la révision, le volume, la date des données et le signal combiné du consommateur. Tout échec de la commande produit un diagnostic fixe.
3. Exercer la commande sur PostgreSQL et OpenSearch éphémères, avec ingestion et consommation pilotées séparément par le test. Vérifier deux lectures identiques pendant l’attente puis la révision et le volume après publication. Vérifier la perte de connexion, les refus d’exécution et la validité des fichiers touchés.

Le lot porte sur une commande locale sans effet sur le schéma, les rôles ou l’interface. Statut et reproduction dans la [preuve de validation](../../docs/validation/TASK-0163.md).

Le diagnostic de publication de TASK-0163 est accepté sur le prototype synthétique à `main@13f84bb7`, arbre `416fa6bd`. Les cinq workflows du push ont réussi à la première tentative. Le job de projection a exécuté les trois tests de la commande et les quinze phases PostgreSQL/OpenSearch. La CI compte 710 tests navigateur réussis et dix exclusions. Le parcours dédié des deux révisions a été vérifié localement. [Qualification sur main](https://github.com/CleMeY15/auto-world/pull/309) · [Projection du push](https://github.com/CleMeY15/auto-world/actions/runs/46197218768/job/141141035921).
