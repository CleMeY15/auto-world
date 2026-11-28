# TASK-0163 — Lire la publication de recherche synthétique

Responsable implémentation Codex gpt-6.2-astra / ultra, branche `t3/search-publication-diagnostic`, base intégrée `dc7eb79e`. Revue et livraison confiées au coordinateur. Dépendances livrées sur main pour le prototype isolé : stockage [0104](../../docs/validation/TASK-0104.md), projection [0105](../../docs/validation/TASK-0105.md), prototype persistant [0119](../../docs/validation/TASK-0119.md). Périmètre défini par [ADR-0028](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md) et [ADR-0030](../../docs/decisions/ADR-0030-prototype-search-projection.md).

## Plan et acceptation

1. Lire une fois la publication PostgreSQL avec le rôle API sur le projet de test existant du checkout. Réutiliser les conditions prototype/demo et la vérification de propriété et de port loopback.
2. Distinguer l’absence de publication d’une lecture en échec. Pour une publication, rendre l’index, la révision, le volume, la date des données et le signal combiné du consommateur. Tout échec de la commande produit un diagnostic fixe.
3. Exercer la commande sur PostgreSQL et OpenSearch éphémères, avec ingestion et consommation pilotées séparément par le test. Vérifier deux lectures identiques pendant l’attente puis la révision et le volume après publication. Vérifier la perte de connexion, les refus d’exécution et la validité des fichiers touchés.

Le lot porte sur une commande locale sans effet sur le schéma, les rôles ou l’interface. Statut et reproduction dans la [preuve de validation](../../docs/validation/TASK-0163.md).

Le diagnostic de publication de TASK-0163 est intégré à `main@13f84bb7`, arbre `416fa6bd` identique à la source `8358b1c2`. Les neuf jobs de la source ont réussi. Le job de projection a exécuté les trois tests ciblés de la commande. La qualification des cinq workflows du push est en cours. [Projection source](https://github.com/CleMeY15/auto-world/actions/runs/46195656201) · [Projection du push](https://github.com/CleMeY15/auto-world/actions/runs/46197218768) · [PR 309](https://github.com/CleMeY15/auto-world/pull/309).
