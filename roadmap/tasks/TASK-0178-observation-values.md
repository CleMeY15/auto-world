# TASK-0178 — Valeurs distinctes dans une version d’annonce

Voie indépendante Internal Ops / Provenance du prototype synthétique. Base `origin/main@13f84bb7`, branche `t3/task-0178-price-mileage-discrepancies`. Exécutant Codex gpt-6.2-astra, effort ultra. Revue et intégration au coordinateur.

## Objectif et plan

1. Réutiliser la lecture locale protégée de [TASK-0162](TASK-0162-inspection-ingestion.md) sur le projet explicitement désigné.
2. Lire les [observations conservées](../../services/ingestion/prototype/migrations/0001-connector-store.up.sql) des runs terminés de la source du manifeste. Comparer les valeurs numériques distinctes d’un même champ dans une même version, à devise ou unité identique. Livrer une liste ordonnée et bornée.
3. Tester la CLI sur un projet PostgreSQL éphémère propriétaire. Le corpus SDK contradictory doit donner uniquement deux prix en EUR, y compris après replay. Une seconde version doit isoler le changement de prix, les devises et les unités, dédupliquer les confiances et rendre les deux kilométrages décimaux. Vérifier également base vide, run ouvert et coupure.

Diagnostic opérateur en lecture seule, réservé aux fixtures. Les limites, la commande et les résultats sont consignés dans la [preuve locale](../../docs/validation/TASK-0178.md).
