# TASK-0155 — CI du catalogue privé sur fixtures

Acceptée pour le prototype synthétique sur `main@54a88547`. La matrice en CI a produit les 40 inspections et leurs 40 captures. [Résultat final de PR 299](https://github.com/CleMeY15/auto-world/pull/299).

## Definition of Ready

Priorité qualité, voie CI. Responsable implémentation Codex gpt-6.2-astra / ultra, revue indépendante et livraison par le coordinateur. Branche `task-0155-private-catalog-ci`, base main `7c7874e9` après PR297 et PR298. Ce lot utilise leur matrice existante et peut avancer indépendamment de TASK-0153 et TASK-0154.

## Plan et acceptation

1. Vérifier les déclencheurs CI existants et reproduire le [parcours synthétique](../../apps/web/test/private-catalog-browser.mjs) de main dans un checkout dédié. Réutiliser le socket de fixture, le port loopback éphémère et les interceptions média.
2. Exécuter ce même parcours en PR et sur push main quand le web, ses dépendances ou sa recette changent. Installer le workspace figé et les deux moteurs avec la préparation APT existante. Construire le web privé dans un job à part avec les seuls droits de lecture du code.
3. Vérifier la propagation des erreurs et la conservation des captures, mesures et journaux disponibles. Exécuter en série les contrôles web locaux puis éprouver le workflow sur la PR brouillon. Consigner les résultats, les limites et le retour arrière dans le [registre](../../docs/validation/TASK-0155.md).

Périmètre attribué : workflow, recette CI et documents de tâche/validation. La matrice et ses assertions, l’interface, les données, le déploiement et les règles de protection de branche relèvent de leurs propriétaires. Coût inconnu. Réévaluer après deux essais de même cause. Statut : en validation.
