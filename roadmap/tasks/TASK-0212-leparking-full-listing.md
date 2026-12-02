# TASK-0212 — catalogue Le Parking et collecte segmentée

Statut proposé en revue, dépendance TASK-0211 (PR #371). Développement GPT-6.2
Astra via Codex direct VPS, pilotage Claude Opus 5.5. Le lecteur AutoFind.tech
doit pouvoir présenter provenance, photo et spécifications depuis catalogue.
Périmètre limité au connecteur privé, contrat ADR-0045. Livrables et acceptation
sont la migration 001 → 002 réversible, le réenrichissement des observations
sans consommation de quota, les filtres publics vérifiés et la reprise mensuelle
par segment sous budget. Valider sur fixtures synthétiques, PostgreSQL jetable,
archives privées en lecture et qualification HTTP bornée. La mise en base et le
premier lot appartiennent au pilote après revue.
