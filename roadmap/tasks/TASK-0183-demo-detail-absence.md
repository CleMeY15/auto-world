# TASK-0183 — Établir l’absence d’une fiche de démo

P1 · API · Prototype synthétique · En revue sur la base `179c386a`.

Lors d’un accès direct à une fiche, la démo doit permettre de réessayer si la projection ne suffit pas à établir son absence. Les routes de détail et les ports déjà livrés sur la base fournissent les dépendances de cette correction.

- Réserver le 404 `not_found` à une enveloppe de détail valide, complète, vide et de total nul. Une absence en état partiel ou périmé donne 503 `read_unavailable`.
- Aligner les ports synthétiques V1/V2 sur les lecteurs persistants et vérifier la règle à la frontière HTTP pour un port injecté.
- Vérifier avec Fastify le passage du même identifiant de 503 à 200, la borne de fraîcheur, les fiches présentes et les recherches vides. Vérifier aussi le résultat typé et l’annulation au port.

Contrats applicables : [état de projection V1](../../docs/decisions/ADR-0013-demo-search-contract.md), [transport](../../docs/decisions/ADR-0014-demo-search-api.md), [extension V2](../../docs/decisions/ADR-0020-synthetic-listing-description-v2.md) et [lecture persistante](../../docs/decisions/ADR-0030-prototype-search-projection.md).

[Reproduction, validations et limites](../../docs/validation/TASK-0183.md).
