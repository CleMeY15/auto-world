# TASK-0226 — Un seul nom de produit : AutoFindex

## Brief / Definition of Ready

- Statut : **livré pour intégration le 14 décembre 2026**, P2, jalon M0, voie légère (documentation). Pilote et auteur : Claude Opus 5.5 ; petit changement réalisé directement par le pilote selon [TEAM.md](../../TEAM.md). Branche `docs/autofindex-name`, base `main@049654c1`.
- Résultat : décision du propriétaire du 2 décembre 2026, un nom de produit unique **AutoFindex** dans l'interface, les métadonnées et la documentation. Les identifiants techniques sont conservés : paquets `@auto-world/*`, dépôt, domaine, unités et chemins `aw-*`.
- Constat du 14 décembre 2026 : l'interface web (`apps/web/src`) et ses métadonnées n'emploient déjà que « AutoFindex ». Les anciens noms subsistent dans la documentation vivante et dans quelques fichiers d'exploitation.
- Périmètre livré : titres et mentions de `README.md`, `ROADMAP.md`, `AGENTS.md`, `TEAM.md`, `DESIGN.md`, `docs/PRODUCT_UX.md`, `docs/DEVELOPMENT_WORKFLOW.md`, `roadmap/DELIVERY.md`, `services/api/README.md`, `packages/design-system/README.md`.
- Exclusions volontaires :
  - Documents datés : ADR, validations, historique, fiches antérieures, `roadmap/CURRENT.md` antérieur au 14 décembre. Ils restent des preuves datées.
  - Descriptions systemd de `infra/private-web` (« Auto World private… », « AutoFind… ») : fichiers d'autorité contrôlés par le publisher. À renommer lors d'une prochaine livraison qui les requalifie.
  - En-tête `User-Agent: AutoWorld/1.0` du collecteur Le Parking : identité présentée à un tiers en production. À changer seulement avec l'accord du propriétaire et une reprise maîtrisée du collecteur.
  - Voie Leboncoin (`connectors/leboncoin-spike`) : gelée par le propriétaire.

## Acceptation et vérification

| Critère observable | Contrôle | Preuve |
| --- | --- | --- |
| Plus d'ancien nom dans la documentation vivante listée | `git grep -P "Auto World\|AutoFind\b\|AutoWorld"` sur ces fichiers | Aucune occurrence |
| Identifiants techniques inchangés | `git diff --stat` limité aux fichiers Markdown listés | Aucun fichier de code, paquet ou unité modifié |
| Liens et secrets | CI `quality`, `git diff --check` | Contrôles verts |

## Suite

Renommer les descriptions systemd lors de la prochaine requalification du publisher. Proposer au propriétaire le nouvel en-tête du collecteur.
