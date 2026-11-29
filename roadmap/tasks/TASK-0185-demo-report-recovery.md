# TASK-0185 — Réessayer la lecture d’un rapport de démonstration

P1 · prototype synthétique · en cours de qualification. Exécution web Codex gpt-6.2-astra / ultra sur `t3/demo-report-temporary-recovery`, base `a2f73b3e`. La revue indépendante et les manifestes de livraison relèvent du coordinateur.

## Parcours et contrat

Depuis la fiche B2, ouvrir un rapport joint pendant une panne du lecteur de corpus. Le document HTML doit expliquer l’indisponibilité et proposer une nouvelle lecture de la même adresse au clavier. Le lien de retour vise la fiche exacte et conserve le comportement de l’onglet ouvert depuis l’annonce. Les liens fonctionnent aussi avant hydratation. Après reprise, le lecteur présente le document synthétique attendu avec sa provenance.

Dépendances intégrées sur la base : [TASK-0129](TASK-0129-histovec-message.md) fournit le rattachement local et [TASK-0166](TASK-0166-demo-report-navigation.md) le contexte de retour. [ADR-0034](../../docs/decisions/ADR-0034-synthetic-listing-reports.md) réserve la lecture aux documents explicitement fournis et au corpus confirmé.

## Plan et critères

1. Contrôler le mode et le couple avant la lecture bornée du DTO V2. Rendre le document en 200 uniquement après validation du corpus. Refuser en 404 le couple inconnu, le mode interdit, une absence confirmée ou un corpus différent.
2. Rendre un 503 temporaire sur panne ou réponse inexploitable. Écarter observation, provenance et liens vers les autres rapports du HTML et des propriétés sérialisées. Réutiliser le rendu serveur Next et les liens du lecteur.
3. Rejouer panne, refus et reprise sur fixtures, vérifier clavier, retour, vues mobile/bureau et liens sans JavaScript. Exécuter lint, types et build web, avec tests ciblés. Recette locale isolée des processus partagés.

Le statut HTTP rend la panne observable sans nouvelle journalisation de référence de rapport. Retour arrière par révocation du commit, sans migration. Périmètre limité au web synthétique local.

## Preuves locales

- Build, types et lint web réussis. Après compilation du web, `node --test apps/web/test/demo-report-recovery.mjs` vérifie les statuts 404/503/200, les propriétés rendues, le retour pendant la panne et le nouvel essai à l’adresse exacte, paramètres compris. Chromium et WebKit valident le retour dans l’onglet d’origine après actualisation. Chromium bureau valide les liens au clavier, JavaScript désactivé.
- Le test unitaire `vehicle-reports.test.mjs` passe. Les quatre cas existants de `vehicle-reports.spec.ts` passent sur Chromium et WebKit en 12,5 s, sans retry. La recette utilise l’API synthétique et des ports temporaires propres au checkout. Depuis la recherche triée, le retour restitue les critères, l’ordre des résultats et le focus sur B2.
- Inspection du focus et des deux actions à [390 × 844](../../docs/validation/TASK-0185/chromium-390.png) et [1440 × 900](../../docs/validation/TASK-0185/chromium-1440.png). Le test vérifie aussi la largeur du document aux deux formats.
- La première recette de reprise a révélé la perte du contexte lors d’une actualisation par le Pages Router. Le contrôle de fermeture de l’onglet après ce rechargement couvre la correction. Revue indépendante et acceptation source/main en attente. Les suites générales et l’intégration sur stack réelle sont hors de cette recette.
