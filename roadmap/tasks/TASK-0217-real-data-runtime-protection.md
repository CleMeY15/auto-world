# TASK-0217 — Protéger la base des annonces réelles

## Brief / Definition of Ready

- **Statut : READY pour le code, actions de production en attente d'accord.** P0, voie complète (données réelles, exploitation). Ouverte le 3 décembre 2026 par la décision du propriétaire sur [ADR-0047](../../docs/decisions/ADR-0047-close-image-admission.md). Pilote : Claude Opus 5.5. Base : `main` après fusion d'ADR-0047.
- **Constat du 3 décembre 2026.** Le catalogue privé d'autofind.tech lit ses annonces réelles (Le Parking, Leboncoin masqué) dans la base `autoworld` du conteneur `aw-test-435e897c-…-postgres-1`. Le volume pèse environ 1,5 Go. Ce projet Compose porte le préfixe des projets de test du prototype et a été lancé depuis le checkout principal. La fonction `reset` de `scripts/data-infra/runtime.mjs` supprime les volumes d'un tel projet. Aucune sauvegarde automatique n'existe : le seul dump trouvé date du 26 novembre et pèse 17 Ko, avant l'import Le Parking.
- **Résultat attendu.** Une perte du conteneur, du volume ou une commande de test mal ciblée ne fait perdre au plus qu'une journée d'annonces. La restauration est vérifiée chaque semaine. La base réelle ne partage plus un projet de test.
- **Dépendances.** TASK-0005 (DONE fonctionnel), [ADR-0045](../../docs/decisions/ADR-0045-leparking-observations.md) et [ADR-0046](../../docs/decisions/ADR-0046-private-catalog-leparking.md) pour les rôles SQL, [procédure du catalogue](../../docs/operations/PRIVATE_CATALOG_RELEASE.md).
- **Rôles** ([TEAM.md](../../TEAM.md)) : développement GPT-6.2 Astra, revue Gemini 4 Carbon, exploitation par le pilote après accord du propriétaire.

## Lots

| Lot | Contenu | Accord requis |
| --- | --- | --- |
| A — Sauvegarde | Script de `pg_dump -Fc` par `docker exec`, vers un dossier privé hors dépôt (mode 0700/0600), avec rotation (7 quotidiennes, 4 hebdomadaires) et reçu JSON (taille, SHA-256, nombre de lignes des tables d'annonces). Unité systemd utilisateur et minuteur quotidien. | Code : non. Installation et première exécution : oui |
| B — Restauration vérifiée | Restauration hebdomadaire du dernier dump dans un conteneur PostgreSQL jetable, de même image, sans port publié. Comparaison des comptes de lignes avec le reçu, puis destruction du conteneur. Échec visible dans le journal. | Code : non. Installation : oui |
| C — Séparation | Projet Compose dédié `autofind-prod`, volume nommé, même image épinglée. Bascule par dump et restauration pendant une coupure courte, mise à jour de la configuration du lecteur, contrôle du catalogue, puis conservation de l'ancien projet jusqu'à validation. | Oui, avec créneau fixé par le propriétaire |

## Acceptation et vérification

| Critère observable | Contrôle prévu / cas limite | Preuve attendue |
| --- | --- | --- |
| Sauvegarde complète et cohérente | Dump d'une base de test PostgreSQL jetable avec fixtures ; reçu dont les comptes égalent la source ; dossier refusé s'il est lisible par d'autres | Tests du script, exécution locale sur conteneur jetable |
| Rotation bornée | Simulation de 40 jours de dumps : 7 quotidiens et 4 hebdomadaires restent | Test unitaire |
| Restauration vérifiée | Restauration dans un conteneur neuf ; un dump tronqué ou un compte différent fait échouer | Tests et journal |
| Aucun effet sur le service | Lecture seule sur la base en service, pas d'arrêt du lecteur ni du minuteur Le Parking | Revue du script ; premier lancement observé |
| Secrets | Aucun mot de passe dans le dépôt, les arguments de processus ou les journaux | Revue, Secretlint |

## Commandes et gates

Tests du script (Node ou Python, comme les outils voisins), `pnpm run lint`, `pnpm run typecheck` si TypeScript, Secretlint, CI verte. Revue indépendante Gemini 4 Carbon en lecture seule.

## Exploitation et retour arrière

Retirer le minuteur et l'unité suffit à revenir en arrière. Les dumps restent dans leur dossier privé. La séparation (lot C) conserve l'ancien projet et son volume intacts jusqu'à la validation du propriétaire. Aucune suppression de volume n'est prévue par cette tâche.
