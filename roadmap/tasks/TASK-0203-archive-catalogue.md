# TASK-0203 — Vérifier les sources complètes du catalogue avant construction

P1, voie de publication du catalogue membre. Responsable Codex gpt-6.2-astra, effort ultra. Base `2e32f481`, branche `feat/task-0203-archive-catalogue`. [Tentative de publication et tests du produit](https://github.com/CleMeY15/auto-world/pull/354#issuecomment-7276524642).

L’opérateur doit pouvoir présenter à la revue l’archive exacte qui alimenterait la construction et tous les chemins qui diffèrent d’une base identifiée. L’outil de lecture se lance depuis une copie de confiance, avant extraction ou exécution du produit. Le [contrat du gestionnaire](../../docs/operations/PRIVATE_CATALOG_RELEASE.md) conserve la décision d’admission des sources et les contrôles indépendants des données.

## Critères

- Vérifier l’archive TAR locale produite par Git pour un commit complet, y compris les fichiers hors du parcours web. Contrôler la présence de chaque objet, ses octets, son type et son mode exécutable.
- Présenter les identités des deux commits et arbres, l’empreinte de l’archive et le delta exhaustif des chemins. Signaler les suppressions et les changements de mode.
- Refuser une archive altérée, tronquée, prolongée ou incomplète et une entrée non représentable. Aucun résultat positif après échec.
- Tester sur des dépôts jetables et sur la fusion du catalogue. Revue indépendante en lecture seule avant livraison. Ressources locales, sans port ni base véhicules. Budget non mesuré.

[Validation locale et revue](../../docs/validation/TASK-0203.md).
