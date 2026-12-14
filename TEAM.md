# Équipe T3 Code d’Auto World

Le 2 décembre 2026, le propriétaire a choisi Claude et Gemini en complément de Codex pour ce projet. Cette décision actualise la préférence de fournisseur du pilote « full Codex ». Le même jour, il a fixé la répartition des rôles ci-dessous. Les contrats du dépôt, les dépendances de la roadmap et la définition de Done continuent à déterminer le travail autorisé.

## Du besoin à la revue

Le 14 décembre 2026, le propriétaire a remplacé GPT-6.2 Astra par GPT-6.3 Astra pour tous les rôles Codex. Ne plus déléguer à GPT-6.2.

| Rôle | Modèle et fournisseur T3 | Livrable |
| --- | --- | --- |
| Répartiteur | Claude Opus 5.5 via Claude Code, en tâche planifiée T3 | Lire `ROADMAP.md`, `roadmap/CURRENT.md`, les passages de relais et les PR ouvertes. Proposer au pilote au plus trois tâches prêtes avec leur identifiant, leurs dépendances, le besoin acheteur couvert et un test d’acceptation. Ne pas coder, déléguer, fusionner ni déployer. |
| Pilotage | Claude Opus 5.5 via Claude Code, effort élevé | Cadrer le résultat attendu, vérifier les dépendances, réutiliser la fiche de tâche et attribuer les lots indépendants. Garder l’intégration sous la responsabilité du pilote. |
| Développement | GPT-6.3 Astra (`gpt-6.3-astra`) via l’instance T3 « Codex direct VPS » (`codex_direct_vps`) | Réaliser une tranche verticale avec ses tests. Chaque auteur parallèle reçoit son propre worktree T3 et un périmètre de fichiers explicite. |
| Revue | Gemini 4 Carbon via Antigravity | Relire en contexte neuf et en lecture seule la révision exacte, les critères et les preuves. Rapporter les défauts reproductibles et les contrôles manquants. Le pilote attribue les corrections. |
| Rédaction | Gemini 4 Neon via Antigravity | À partir du comportement vérifié, proposer les libellés, états vides ou passages de documentation concernés. Préciser le parcours et les fichiers dans le brief. |

Le relecteur n’appartient jamais à la même famille de modèles que l’auteur du code relu. Avant une délégation, vérifier le fournisseur et le modèle dans T3. Signaler un accès manquant au propriétaire. Pour un petit changement, le pilote peut réaliser la tranche directement. Pour une fonctionnalité mobile, lire `docs/PRODUCT_UX.md` et rattacher les preuves visuelles à la fiche de validation.

## Quotas et repli

Antigravity ne lance que des modèles Gemini. Il décompte Claude et GPT dans un pool partagé, avec une fenêtre de cinq heures et une limite hebdomadaire. Deux délégations Opus en parallèle l’ont vidé en quinze minutes le 2 décembre, alors que le pool Gemini restait plein.

| Rôle bloqué par un quota | Remplaçant |
| --- | --- |
| Développement (Astra, Codex) | Claude Opus 5.5 via Claude Code, puis Gemini 4 Carbon via Antigravity |
| Revue (Carbon, Antigravity) | Gemini 4 Neon via Antigravity, puis Claude Opus 5.5 via Claude Code en dernier recours |
| Pilotage ou répartition (Opus, Claude Code) | Attendre la réinitialisation du crédit Claude et le signaler au propriétaire |

Pour la revue, le pilote passe d’un niveau au suivant sans demander l’avis du propriétaire dès qu’une délégation échoue sur un quota. Il ne saute un niveau que si le relecteur appartiendrait à la famille de l’auteur :

- si l’auteur est Gemini, il passe directement à Claude Opus 5.5 ;
- si l’auteur est Claude, il remplace Claude Opus 5.5 par GPT-6.3 Astra via Codex.

Indiquer le fournisseur et le modèle effectifs dans la fiche de tâche et dans la PR.

## Limites de boucle

- Au plus trois tours de revue par PR. Au-delà, le pilote soumet les défauts restants au propriétaire.
- Au plus quatre relais d’agent à agent sans validation humaine.

## Brief à transmettre

| Champ | Ce que reçoit l’agent |
| --- | --- |
| Destinataire | Instance et modèle sélectionnés dans T3 |
| Rôle | Répartition, pilotage, développement, revue ou rédaction |
| Résultat attendu | Une phrase décrivant le résultat observable |
| Contexte | Identifiant de tâche, base Git, contrats, fichiers concernés et décisions acquises |
| Critères | Cas à vérifier, commandes et preuves attendues |
| Limites | Lecture seule ou chemins modifiables, données et actions autorisées |
| Retour | Révision examinée, résultat des contrôles, défauts reproductibles et points ouverts |

## Exemple pour démarrer un fil

> Lis la roadmap et le dernier passage de relais de cette branche. Repère la prochaine tâche prête et explique quel besoin acheteur elle couvre. Donne-moi son identifiant, ses dépendances et un test d’acceptation avant de modifier le code.
