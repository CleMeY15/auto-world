# Équipe T3 Code d’Auto World

Le 2 décembre 2026, le propriétaire a choisi Claude et Gemini en complément de Codex pour ce projet. Cette décision actualise la préférence de fournisseur du pilote « full Codex ». Les contrats du dépôt, les dépendances de la roadmap et la définition de Done continuent à déterminer le travail autorisé.

## Du besoin à la revue

| Rôle | Modèle visé | Livrable |
| --- | --- | --- |
| Pilotage | Claude Opus 5.5, effort élevé | Cadrer le résultat attendu, vérifier les dépendances, réutiliser la fiche de tâche et attribuer les lots indépendants. Garder l’intégration sous la responsabilité du pilote. |
| Développement | Claude Opus 5.5 | Réaliser une tranche verticale avec ses tests. Chaque auteur parallèle reçoit son propre worktree T3 et un périmètre de fichiers explicite. |
| Revue | GPT-6.2 Astra | Relire en contexte neuf la révision exacte, les critères et les preuves. Rapporter les défauts reproductibles et les contrôles manquants. Le pilote attribue les corrections. |
| Rédaction | Gemini 4 Neon via Antigravity | À partir du comportement vérifié, proposer les libellés, états vides ou passages de documentation concernés. Préciser le parcours et les fichiers dans le brief. |

Avant une délégation, vérifier le fournisseur et le modèle dans T3. Signaler un accès manquant au propriétaire. Pour un petit changement, le pilote peut réaliser la tranche directement. Pour une fonctionnalité mobile, lire `docs/PRODUCT_UX.md` et rattacher les preuves visuelles à la fiche de validation.

## Brief à transmettre

| Champ | Ce que reçoit l’agent |
| --- | --- |
| Destinataire | Instance et modèle sélectionnés dans T3 |
| Rôle | Pilotage, développement, revue ou rédaction |
| Résultat attendu | Une phrase décrivant le résultat observable |
| Contexte | Identifiant de tâche, base Git, contrats, fichiers concernés et décisions acquises |
| Critères | Cas à vérifier, commandes et preuves attendues |
| Limites | Lecture seule ou chemins modifiables, données et actions autorisées |
| Retour | Révision examinée, résultat des contrôles, défauts reproductibles et points ouverts |

## Exemple pour démarrer un fil

> Lis la roadmap et le dernier passage de relais de cette branche. Repère la prochaine tâche prête et explique quel besoin acheteur elle couvre. Donne-moi son identifiant, ses dépendances et un test d’acceptation avant de modifier le code.
