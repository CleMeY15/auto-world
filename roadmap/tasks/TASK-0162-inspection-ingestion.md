# TASK-0162 — Inspection locale de l’ingestion synthétique

Voie données du prototype persistant. Responsable fonctionnel : opérateur du prototype. Statut : candidate à la revue indépendante.

## Objectif et dépendances

Donner au responsable du prototype une mesure du volume courant et de la dernière fin d’ingestion par source et périmètre. Rattachement aux capacités Source Registry et inspection d’ingestion de la [roadmap](../../ROADMAP.md#platform-capabilities-supplémentaires). Le [stockage canonique TASK-0104](TASK-0104-supported-data-integration.md) et la [composition TASK-0119](TASK-0119-persistent-web-prototype.md) sont intégrés à main. Les limites de prototype et l’autorité de PostgreSQL suivent [ADR-0028](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md) et [ADR-0030](../../docs/decisions/ADR-0030-prototype-search-projection.md).

## Plan et critères d’acceptation

1. Résoudre le projet local existant et lire le [schéma canonique](../../services/ingestion/prototype/migrations/0001-connector-store.up.sql) avec les droits de lecture existants.
2. Produire un instantané JSON limité à la source synthétique, ses périmètres, le dernier run terminé et sa fin éventuelle, les runs ouverts et les quatre compteurs de projections. Préserver les sources et périmètres sans activité terminée.
3. Vérifier sur PostgreSQL éphémère la séparation de deux périmètres, un retrait, un replay identique et les cas sans date. Documenter la [commande](../../docs/PROTOTYPE_WEB.md#inspecter-lactivité-dingestion) et la [validation](../../docs/validation/TASK-0162.md).
