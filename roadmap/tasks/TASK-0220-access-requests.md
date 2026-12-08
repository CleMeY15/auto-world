# TASK-0220 — Demander et administrer un accès

P1 · voie complète · livrée pour revue indépendante sur `feat/task-0220-access-requests`, base main 80258047. Dépend du socle TASK-0130 livré. PR 362 indépendante. Décision propriétaire du 7 décembre, [ADR-0049](../../docs/decisions/ADR-0049-access-requests.md). Frontière sensible identité, privilèges, notifications et effacement.

Développement dans un worktree unique par GPT-6.2 Astra, Codex direct VPS, xhigh. Le pilote porte l'intégration et attribue la revue indépendante prévue dans [TEAM.md](../../TEAM.md). Aucune sous-délégation. Coût inconnu. Après deux échecs identiques, changer d'hypothèse.

1. Étendre l'autorité Django avec migrations additives, formulaire public, gestion des décisions staff et file de notifications.
2. Relier les routes au frontal, répéter demande, décision, connexion et révocation sur ports loopback libres, base jetable et messagerie de test.
3. Vérifier les états vides, erreurs et confirmations, clavier, contraste, Chromium/WebKit, mobile/bureau et clair/sombre. Exécuter lint, types, tests, build, suites Python, secrets et audit en série. Lier [validation](../../docs/validation/TASK-0220.md) et [activation/rollback](../../docs/operations/PRIVATE_ACCESS.md).

Acceptation attendue : identité inactive avant approbation, réponse neutre aux doublons, notification de chaque décision, accès membre ordinaire après approbation, révocation de toutes les sessions, historique et effacement. Aucun déploiement dans ce lot.

Revue 1 du 7 décembre prise en compte sur la PR #397. Les corrections, les captures et les conditions d’admission du publisher avant maintenance sont consignées dans [la validation](../../docs/validation/TASK-0220.md#revue-1-et-corrections). Nouvelle revue et décision de mise en service attendues.

Revue 2 du 8 décembre corrigée par GPT-6.2 Astra, Codex direct VPS, xhigh. Le pilote dispose des [preuves de confirmation, de quotas et de rendu](../../docs/validation/TASK-0220.md#revue-2-et-corrections) pour le dernier tour.

R2-B1 corrigé le 8 décembre par Claude Opus 5.5 (Claude Code, effort élevé), en repli d’Astra pour cause de quota. Main est intégré jusqu’à `f356b8dc`. Le diff du publisher et le générateur visent exactement le publisher installé après #402, et un banc sans root les rejoue. [Empreintes et contrôles](../../docs/validation/TASK-0220.md#revue-2--r2-b1-et-intégration-de-main). Dernier tour de revue (3/3) à attribuer hors famille Claude.
