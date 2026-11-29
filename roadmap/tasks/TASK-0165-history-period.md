# TASK-0165 — Retrouver les observations d’une période

P1 · Démo synthétique · Responsable de réalisation : web · En revue. Branche `t3/demo-history-date-filter`, base `cc08d834`.

Depuis la fiche de publication, l’acheteur ouvre l’historique du prix ou du kilométrage, saisit une ou deux dates puis applique la période. Il doit pouvoir atteindre directement un jour ancien, conserver les ex æquo et revenir à toutes les dates au clavier ou au toucher, y compris après déconnexion.

1. Filtrer la projection UTC de [TASK-0110](TASK-0110-synthetic-observation-history.md) dans chaque volet. Les deux dates sont incluses. La sélection du DTO reste visible.
2. Appliquer les groupes de huit de [TASK-0128](TASK-0128-progressive-history.md) aux correspondances. Une période inversée conserve la dernière lecture valide. Un résultat vide explique la période et permet de l’effacer.
3. Vérifier un parcours synthétique de bout en bout sur mobile et bureau, les bornes UTC, le focus, l’indépendance des champs et le plafond existant.

Portée locale selon [ADR-0028](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md). La revue de livraison appartient au coordinateur. [Preuves et limites](../../docs/validation/TASK-0165.md).

Le filtre de dates UTC de TASK-0165 est accepté sur le prototype synthétique à `main@179c386a`. Les quatre workflows du push ont réussi au premier essai. Les deux moteurs ont exercé le filtre sur mobile (390 px) et sur bureau (1 440 px). La CI compte 714 tests navigateur réussis et dix exclusions. Le catalogue privé compte 45 inspections et le prototype persistant dix phases réussies. [Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46200747931/job/141153782519) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46200747931/job/141153782541) · [PR 311](https://github.com/CleMeY15/auto-world/pull/311).
