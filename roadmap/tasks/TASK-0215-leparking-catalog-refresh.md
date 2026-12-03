# TASK-0215 · Actualiser le catalogue Le Parking chaque heure

Dépendance : projections et index uniques de TASK-0213 (#374). Décision propriétaire du 3 décembre 2026. Développement : GPT-6.2 Astra via Codex direct VPS. Pilotage : Claude Opus 5.5. État : proposé en revue.

La projection affichée doit suivre la collecte sans bloquer sa progression. Le minuteur utilisateur lance le script sous verrou (211, 1). Le rôle dédié maintient les deux vues dans une transaction. Après commit, le lecteur relève leurs tailles et compare les deux dernières observations. Accepter le passage normal et le chevauchement ignoré, signaler par code 2 un échec ou un retard supérieur à huit heures. Le scan de collecte reste indépendant.

Valider le cycle de migration, les privilèges, la concurrence et les codes de sortie sur PostgreSQL 17 isolé. [Résultats](../../docs/validation/TASK-0215-leparking-catalog-refresh.md) · [Installation et retrait](../../docs/operations/PRIVATE_CATALOG_RELEASE.md#migration-004-et-surveillance).
