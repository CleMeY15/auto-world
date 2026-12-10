# TASK-0222 · Collecte continue Le Parking

## Brief et responsabilités

P1, voie complète, en validation pour revue sur t3/leparking-continuous-collection, base intégrée 460dac0c (#396).
Le propriétaire a communiqué le 7 décembre l'autorisation ADS4ALL de parcourir tous les pays.
Cible acheteur : des annonces revues tous les quatre jours, avec prix actualisés et retraits conservés en historique.
Le pilote assure l'intégration et l'accord de mise en service. Développement initial OpenAI GPT-6.2 Astra, Codex direct VPS, effort très élevé. Revue 1 Gemini 4 Neon via Antigravity sur `b16b3210`. Corrections de la revue 1 développées par Claude Opus 5.5 via Claude Code, effort élevé, en repli d'Astra pendant la limite d'usage Codex (jusqu'au 10 décembre 07:31), selon [la charte](../../TEAM.md). Revue 2 à attribuer par le pilote hors de la famille Claude.

## Dépendances et plan

Les contrats TASK-0211 à 0216 sont présents dans la base Git : archive, fiches, lecteur, partitions, rafraîchissement et taxonomie. Réutiliser leur formulaire et leur identité. Le plan mensuel historique reste utilisable au rollback.
1. Migrer de façon additive, préserver les observations et les identités mensuelles.
2. Planifier, relire et reprendre par cycle avec un limiteur commun et un arrêt durable.
3. Vérifier couverture, refus et retraits sur transport local et PostgreSQL 17 jetable. Étudier le lecteur à grande échelle sans changer son moteur.
4. Livrer procédures et mesures, puis revue indépendante de la tête par le pilote.

## Critères et ressources

| Critère | Vérification |
| --- | --- |
| Plafond actif réglable (2 M par défaut), France puis Europe, passage complet tous les 96 h sur ce périmètre, 2,0 requêtes/s par défaut et 2,5 au plus | Plan, priorités, curseurs, échéance entre passages sur horloge simulée, ETA et alerte de retard |
| Nouvelles annonces trouvées en tête de feuille admises dans les places libres, hors feuille frontière | Relecture de tête sur PostgreSQL et HTTP locaux |
| Réponse identique ou modifiée, absence pendant huit jours écoulés | État SQL après reprise et après segment incomplet |
| Refus de la source | Plafond global, ralentissement et arrêt journalisé |
| Croissance bornée de l'archive et estimation de la base | Purge et scénarios dans l'étude de capacité |

Worktree exclusif, essais hors production, socket PostgreSQL privé, HTTP de boucle locale. Budget inconnu, changer de diagnostic après deux échecs identiques. Gates en série : lint, types, test, tests Python et PostgreSQL, secrets, audit. Reprise du 8 décembre : un seul banc PostgreSQL privé à la fois, 768 Mio, 1 CPU, mémoire Node 4096 Mio. Aucune modification visuelle. [Validation](../../docs/validation/TASK-0222.md).
