# TASK-0225 — Reprendre une activation des demandes d’accès après fermeture du terminal

## Brief / Definition of Ready

- P2 · proposition locale prête pour revue · voie complète, frontière sensible entre identité et infrastructure. Branche `t3/access-activation-followups`, base `origin/main@049654c1`.
- Dépend de [TASK-0220](TASK-0220-access-requests.md), fusionnée dans [#397](https://github.com/CleMeY15/auto-world/pull/397) à `8b3171ae` et [activée formulaire fermé](../CURRENT.md) à `875b34b0` le 14 décembre 2026. Suite aux trois remarques mineures de la quatrième revue et au retour d’exploitation.
- Pilotage Claude Opus 5.5, effort non observé. Auteur unique GPT-6.3 Astra, Codex direct VPS, effort élevé. Revue indépendante à attribuer par le pilote selon la [charte](../../TEAM.md). Aucun relais, push, déploiement ou changement de service dans ce lot.
- Seuls la [procédure](../../docs/operations/PRIVATE_ACCESS.md), le [banc](../../tests/private-access-activation.py) et les deux fiches de suivi changent. Réutiliser les empreintes, le diff et le générateur de TASK-0220. Worktree T3 dédié, dépôt Git temporaire, copies isolées sous Bubblewrap, bases Django jetables. Aucun port de production, accès aux comptes réels ou changement du publisher.
- Budget inconnu. Après deux échecs identiques, changer d’hypothèse. Hors cohorte produit du pilote et sans interface utilisateur.

## Acceptation et vérification

| Résultat attendu | Contrôle | Preuve |
| --- | --- | --- |
| La fusion divergente respecte les révisions choisies | Parents Git distincts de HEAD et origin/main, conservation du fichier témoin | Parents et blob observés |
| Le refus vient du code épinglé | Altérer une dépendance sur une copie et exercer le bloc négatif | Arrêt avant import, refus précis sur copie intacte |
| Un nouveau terminal retrouve la bonne sauvegarde | Affichage et fichier privé root 0600, reprise sans variable héritée | Mode, identité et restauration vérifiés dans le bac isolé |
| Le produit précède les fichiers au retour arrière | Faire échouer prepare puis, séparément, publier et revenir au prédécesseur | SHA, build, fichiers, modes, politique et absences rétablis |
| L’opérateur sait traiter un descendant et le rôle staff | Comparaison Git du cas réel et contrôle sans terminal | Procédure et test de migration |

## Plan d’exécution

1. Rejouer les échecs sur des copies de l’état antérieur à l’activation.
2. Corriger la procédure et son banc, contrôler l’ordre de reprise et les refus.
3. Figer la révision, exécuter les contrôles en série et transmettre la [validation](../../docs/validation/TASK-0225.md) au pilote.

## Commandes et gates

Exécuter `python3 -I -B tests/private-access-activation.py` sur les copies historiques, puis `python3 -B infra/private-web/test/access.py` et `python3 -B infra/private-web/test/access_upgrade.py` avec `PRIVATE_WEB_NGINX=/opt/aw-private-web/bin/nginx`, `pnpm secrets:check` et `git diff --check`. Aucun paquet applicatif, contrat de données ou dépendance modifié. Revue en lecture seule et contrôles source/main à coordonner par le pilote.

## Exploitation et livraison

Le chemin de sauvegarde ne contient aucun secret. Garder les originaux et leurs empreintes privés. Aucun changement de schéma ni de télémétrie. Pour retirer l’outillage, revenir sur les commits de cette tâche en conservant les sauvegardes. Le [retour arrière de l’activation](../../docs/operations/PRIVATE_ACCESS.md#5-revenir-au-prédécesseur) reste distinct.
