# TASK-0214 — plan Le Parking par modèle et collecte France en premier

En revue. Dépend de TASK-0212, PR empilée sur sa branche. Développement par
GPT-6.2 Astra via Codex direct VPS, pilotage Claude Opus 5.5.

Le pilote doit pouvoir planifier toutes les marques pour un pays, reprendre
après une interruption et admettre d’abord les annonces France dans son budget.
Le contrat de segment figure dans ADR-0045. L’acceptation porte sur les facettes
modèle avec contrôle du filtre et de l’écart, les marques hors top 30, le coût
par pays, l’ordre intermarques et la conservation des données et curseurs 002
à la migration. Les fixtures synthétiques, le PostgreSQL jetable et les mesures
HTTP bornées sont détaillés dans la [fiche de validation](../../docs/validation/TASK-0214-leparking.md).
La revue indépendante, l’application de 003 et le premier lot relèvent du pilote.
