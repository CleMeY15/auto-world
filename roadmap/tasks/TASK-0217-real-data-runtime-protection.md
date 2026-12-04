# TASK-0217 — Protéger la base des annonces réelles

## Brief / Definition of Ready

- **Statut : DONE le 4 décembre 2026**, lots A, B et C en service avec l'accord du propriétaire. Lot C : base déplacée vers `autofind-prod` en PostgreSQL 17.12 ([trace](../../docs/validation/TASK-0217-cutover.md), PR 387). Lots A et B : sauvegarde quotidienne et restauration hebdomadaire vérifiée, installées depuis `main@a4941e2d` (PR 386), première exécution réelle réussie ([validation](../../docs/validation/TASK-0217.md#première-exécution-en-production)). Reste hors périmètre : copie hors du VPS (destination à choisir par le propriétaire) et purge de la copie figée dans le projet du prototype. Historique : P0, voie complète, ouverte le 3 décembre 2026 après [ADR-0047](../../docs/decisions/ADR-0047-close-image-admission.md).
- **Constat du 3 décembre 2026.** Le catalogue privé d'autofind.tech lit ses annonces réelles (Le Parking, Leboncoin masqué) dans la base `autoworld` du conteneur `aw-test-435e897c-…-postgres-1`. Le volume pèse environ 1,5 Go. Ce projet Compose porte le préfixe des projets de test du prototype et a été lancé depuis le checkout principal. La fonction `reset` de `scripts/data-infra/runtime.mjs` supprime les volumes d'un tel projet. Aucune sauvegarde automatique n'existe : le seul dump trouvé date du 26 novembre et pèse 17 Ko, avant l'import Le Parking.
- **Résultat attendu.** Une perte du conteneur, du volume ou une commande de test mal ciblée ne fait perdre au plus qu'une journée d'annonces. La restauration est vérifiée chaque semaine. La base réelle ne partage plus un projet de test.
- **Dépendances.** TASK-0005 (DONE fonctionnel), [ADR-0045](../../docs/decisions/ADR-0045-leparking-observations.md) et [ADR-0046](../../docs/decisions/ADR-0046-private-catalog-leparking.md) pour les rôles SQL, [procédure du catalogue](../../docs/operations/PRIVATE_CATALOG_RELEASE.md). Les composants Leboncoin relèvent d'[ADR-0043](../../docs/decisions/ADR-0043-leboncoin-stop-condition.md) : toute modification de leur configuration demande une décision du propriétaire.
- **Type et risque.** Frontière sensible : données réelles et exploitation du VPS. Le code se développe et se teste sur conteneurs jetables ; aucune action sur la base en service sans accord.
- **Rôles** ([TEAM.md](../../TEAM.md)) : pilotage Claude Opus 5.5 ; développement GPT-6.2 Astra (Codex direct VPS) ; revue Gemini 4 Carbon (Antigravity) ; exploitation par le pilote après accord du propriétaire. Modèles et efforts effectivement employés : rédaction de la fiche par Claude Opus 5.5 (effort élevé), revues de cadrage par Gemini 4 Carbon puis GPT-6.2 Astra (effort élevé) en repli de quota ; développement et exploitation : `unknown`, pas encore commencés.
- **Ressources.** Fichiers attribués au développement : `scripts/ops/catalog-backup/**`, ses tests, `docs/operations/CATALOG_BACKUP.md`, cette fiche et sa validation. Conteneurs PostgreSQL jetables sans port publié. Aucun accès à la base en service pendant le développement.
- **Budget et réévaluation.** Coût inconnu ; changer d'hypothèse après deux échecs identiques sans information nouvelle.

## Lots

| Lot | Contenu | Accord requis |
| --- | --- | --- |
| A — Sauvegarde | Script de `pg_dump -Fc` par `docker exec`, vers un dossier privé hors dépôt (mode 0700/0600), avec rotation (7 quotidiennes, 4 hebdomadaires) et reçu JSON (taille, SHA-256, nombre de lignes des tables d'annonces). Unité systemd utilisateur et minuteur quotidien. | Code : non. Installation et première exécution : oui |
| B — Restauration vérifiée | Restauration hebdomadaire du dernier dump dans un conteneur PostgreSQL jetable, de même image, sans port publié. Comparaison des comptes de lignes avec le reçu, puis destruction du conteneur. Échec visible dans le journal. | Code : non. Installation et première exécution sur un dump réel : oui |
| C — Séparation | Projet Compose dédié `autofind-prod`, volume nommé, même image épinglée. Bascule : suspendre les écrivains (`aw-leparking-catalog-refresh.timer`, collecte Le Parking, `autofind-rust-exports.timer` du propriétaire et minuteurs `autofindex-*`), dump final, restauration, reconfiguration du lecteur **et de chaque producteur** vers `autofind-prod`, contrôle du catalogue, reprise des minuteurs. L'ancien projet reste intact jusqu'à validation. | Oui, avec créneau fixé par le propriétaire ; décision distincte pour les composants Leboncoin |

## Acceptation et vérification

| Critère observable | Contrôle prévu / cas limite | Preuve attendue |
| --- | --- | --- |
| Sauvegarde complète et cohérente | Dump d'une base jetable avec fixtures ; reçu dont les comptes égalent la source ; dossier refusé s'il est lisible par d'autres | Tests du script, exécution locale sur conteneur jetable |
| Rotation bornée | Simulation de 40 jours de dumps : 7 quotidiens et 4 hebdomadaires restent | Test unitaire |
| Restauration vérifiée | Restauration dans un conteneur neuf ; un dump tronqué ou un compte différent fait échouer | Tests et journal |
| Aucun effet sur le service (lots A et B) | Lecture seule sur la base en service, pas d'arrêt du lecteur ni des minuteurs | Revue du script ; premier lancement observé |
| Bascule sans perte (lot C) | Aucune écriture entre le dump final et la reprise ; comptes identiques avant et après | Reçu de bascule |
| Secrets | Aucun mot de passe dans le dépôt, les arguments de processus ou les journaux | Revue, `pnpm run secrets:check` |

UI : non applicable. La tâche n'ajoute ni ne modifie aucun écran ; le contrôle du catalogue après bascule réutilise sa recette existante.

## Plan d'exécution

1. Développer et tester les lots A et B sur conteneurs jetables, puis les faire relire.
2. Demander au propriétaire l'accord d'installation et de première exécution, installer, observer le premier reçu et la première restauration.
3. Préparer le runbook de bascule du lot C, le faire relire, puis l'exécuter sur le créneau fixé par le propriétaire.

## Commandes et gates

Tests du script (Node ou Python, comme les outils voisins), `pnpm run lint`, `pnpm run typecheck` si TypeScript, `pnpm run secrets:check`, `pnpm run audit:dependencies`, CI verte. Revue indépendante Gemini 4 Carbon en lecture seule.

## Exploitation et retour arrière

Retirer le minuteur et l'unité suffit à revenir en arrière. Les dumps restent dans leur dossier privé. La séparation (lot C) conserve l'ancien projet et son volume intacts jusqu'à la validation du propriétaire ; avant la reprise des écritures, son retour arrière consiste à repointer lecteur et producteurs vers l'ancien projet. Après la reprise, un retour exige une nouvelle suspension des écrivains et le transfert vérifié, vers l'ancien projet, des écritures reçues depuis la bascule ; le runbook du lot C le décrit avant exécution. Aucune suppression de volume n'est prévue par cette tâche. Validation : `docs/validation/TASK-0217.md`, à créer avec le premier lot livré.

## Livraison du développement — 4 décembre 2026

- [x] Lot A : commande, rotation et unités prêtes pour le pilote.
- [x] Lot B : commande de restauration vérifiée et unités prêtes pour le pilote.
- [x] Installation et première observation réelle par le pilote (autorisation du propriétaire du 4 décembre) : [première exécution en production](../../docs/validation/TASK-0217.md#première-exécution-en-production).
- [x] Lot C : bascule vers `autofind-prod` le 4 décembre : [reçu de bascule](../../docs/validation/TASK-0217-cutover.md).

[Procédure](../../docs/operations/CATALOG_BACKUP.md) · [Validation des lots A et B](../../docs/validation/TASK-0217.md)
