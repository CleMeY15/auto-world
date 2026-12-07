# TASK-0221 · Filtrer les annonces par pays

P1 · En développement · Demande propriétaire du 7 décembre 2026. Base 80258047, dépendances TASK-0213, TASK-0216 et PR #381 intégrées. Développement et validation locale par GPT-6.2 Astra, Codex direct VPS, effort très élevé. Revue indépendante et décision de publication sous responsabilité du pilote.

## Parcours et acceptation

Le membre sélectionne plusieurs pays, les combine à la marque, au modèle et au prix, consulte le compteur, ouvre une fiche et retrouve sa recherche. Le GET natif, le partage et la sauvegarde conservent les codes. Les cartes et fiches donnent le pays en français et la région connue. Contrats ADR-0037, ADR-0045, ADR-0046, PRODUCT_UX et DESIGN. Voie Leboncoin gelée.

## Plan et contrôles

1. Étendre la projection Le Parking et ses prédicats paramétrés, indexer par migration réversible et mesurer page et facette sur PostgreSQL 17 isolé avec 800 000 lignes.
2. Relier filtres, compteur et URL aux contrôles membres. Tester les valeurs absentes, les critères combinés, le clavier, les libellés accessibles, le texte agrandi et les deux moteurs.
3. Exécuter en série installation figée, lint, types, tests, build, lecteur et harnais privés, secrets et audit. Livrer la branche et les preuves au pilote pour revue.

Les journaux de durée et de statut du lecteur restent les indicateurs opérationnels. [Validation et procédure de publication](../../docs/validation/TASK-0221.md).
