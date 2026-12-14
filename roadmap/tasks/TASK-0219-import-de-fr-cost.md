# TASK-0219 — Estimer le coût d’une voiture d’occasion achetée en Allemagne pour la France

## Brief / Definition of Ready

**P1 · M2 · voie complète (règle fiscale). Étape A acceptée par le propriétaire le 07/12/2026. Étape B intégrée sur main : moteur (PR 393) et calculateur (PR 395), au 14/12/2026. Prochaine étape : barèmes du 1er janvier 2027.** Le particulier doit pouvoir distinguer le prix déjà payé au vendeur, les taxes françaises et les frais encore à engager, même lorsqu’un poste ne peut être chiffré.

- Dépendance intégrée sur la base `origin/main@c21a94fe` : [TASK-0210](TASK-0210-registration-cost-engine.md), PR 367 et 368. [ADR-0044](../../docs/decisions/ADR-0044-registration-cost-engine.md) couvre la mutation française. L’import exige une décision de périmètre et des preuves propres avant toute extension de `packages/fiscal-rules`.
- Corridor : achat par un particulier, VP M1 déjà immatriculée en Allemagne, destination France métropolitaine. La qualification de neuf au sens de la TVA reste à examiner. Hors UE, DROM, usage professionnel, déménagement et mutation française relèvent d’autres parcours.
- Propriétaire de l’intégration : pilote selon [TEAM.md](../../TEAM.md). Pilotage prévu Claude Opus 5.5, effort élevé. Développement lot 1 réalisé par GPT-6.2 Astra, Codex direct VPS, effort élevé. Lot 2 et synthèse ADR/cas réalisés par GPT-6.2 Astra, Codex direct VPS, effort élevé. Lots intégrés par Claude Opus 5.5. Revue 1 réalisée par Claude Opus 5.5, effort effectif non mesuré. Aucun rôle de rédaction distinct mobilisé ici.
- Ressources du lot 1 : branche `docs/task-0219-import-de-fr-sources-lot1`, cette fiche et le [dossier TVA et formalités](../../docs/fiscal/import-de-fr/vat-and-formalities.md). Le lot 2 dispose de son checkout et de `docs/fiscal/import-de-fr/malus.md`. Aucun service, port ni budget chiffré requis. Réévaluer l’hypothèse après deux échecs identiques sans preuve nouvelle.

## Acceptation et vérification

| Critère | Vérification | Preuve attendue |
| --- | --- | --- |
| Provenance par poste | Reprendre les [règles de sourçage de 0210](TASK-0210-registration-cost-engine.md#règles-de-sourçage-non-négociables). Relire article, extrait, publication, effet et consultation. Distinguer estimation, absence de taxe et valeur inconnue. | Deux dossiers sourcés, résultat des liens et questions visibles |
| Bornes TVA et formalités | Vérifier les deux seuils séparément et à égalité, les vendeurs, la marge, les pièces manquantes, le CT étranger, la réception et les titres successifs | Cas manuels, données d’entrée et résultat attendu par poste |
| Première immatriculation française | Rapprocher les dates du titre étranger, du WW éventuel et du premier titre permanent. Tester indépendamment les deux malus et la mutation domestique témoin | Références lot 2, cas chiffrés manuellement et cas d’abstention |
| Autorisation du moteur | Revue fiscale indépendante, corrections et acceptation explicite du dossier complet selon [ADR-0019](../../docs/decisions/ADR-0019-fiscal-rule-versioning-readiness.md) | ADR de corridor et cas de référence acceptés sur une révision identifiée |

## Plan d’exécution

1. Étape A : les deux lots sont intégrés. Relire le [lot malus](../../docs/fiscal/import-de-fr/malus.md), l’[ADR-0048 proposé](../../docs/decisions/ADR-0048-import-de-fr-cost.md), les [cas de référence](../../docs/fiscal/import-de-fr/reference-cases.md) et la [validation locale](../../docs/validation/TASK-0219.md). Le relecteur vérifie les sources sans écrire dans le checkout.
2. Étape B (`READY` depuis l’acceptation de A le 07/12/2026) : définir les entrées, la version des règles, les tests de référence, de dates limites, d’abstention et de non-régression de la mutation française.
3. Vérifier les gates applicables de la [voie complète](../../docs/DEVELOPMENT_WORKFLOW.md) et de la [DoD](../../docs/DEFINITION_OF_DONE.md) sur la révision gelée. Toute surface utilisateur ultérieure devra satisfaire PRODUCT_UX.

## Commandes et gates

Lot documentaire : contrôler les URL officielles avec `curl -sIL` ou lecture HTTP équivalente, les liens relatifs, `git diff --cached --check` et `pnpm secrets:check`. Les preuves HTTP figurent au dossier. Aucun package ni parcours UI modifié dans ce lot. À l’étape B, exécuter lint, types, tests unitaires et d’intégration et build des packages affectés.

## Exploitation et livraison

Dépôt documentaire, sans migration, télémétrie ni activation. Retour arrière par réversion du commit documentaire. Le pilote intègre les deux branches, rattache la validation de la révision complète au checkpoint et au pilote, puis sollicite la revue. L’acceptation de A reste ouverte.

Contrôles du lot 1 le 07/12/2026 : chemins relatifs présents, contrôle des 35 URL consigné au dossier, `git diff --cached --check` et `pnpm secrets:check` réussis. Le premier lancement de secrets:check a signalé l’absence de dépendances dans le nouveau checkout. Installation depuis le lockfile avec `pnpm install --filter auto-world --frozen-lockfile --ignore-scripts`, puis nouvelle exécution. Le bilan ne porte que sur ces deux fichiers documentaires.

## Revue 1 et corrections

Claude Opus 5.5 a assuré le tour 1 en repli de Gemini 4 Carbon (quota Antigravity épuisé). Tour 2 sur `f8e4b8fd`, même relecteur en repli : PASS, cinq corrections mineures apportées par le pilote ([validation](../../docs/validation/TASK-0219.md#revue-fiscale-2-et-corrections-du-pilote)). Étape A en attente d'acceptation par le propriétaire. Corrections depuis `0ed66306` par GPT-6.2 Astra, Codex direct VPS, effort élevé. L. 421-36 est versionné en 2026, 2027 et 2028. Le lot TVA distingue le CGI du CIBS à la livraison. Le cas WW isole ses postes inconnus. L’ADR porte D1–D3 et les abstentions. Cinq cas de 2027 et un rejeu rétroactif complètent les 17 cas du premier tour. L’étape A attend le verdict indépendant du tour 2 et l’acceptation du propriétaire.

## Étape B — lot 1

Base de développement `4c37a118`, branche `feat/task-0219-import-engine`. Propriétaire du lot : GPT-6.2 Astra, Codex direct VPS, effort très élevé. L'étape A acceptée fournit le contrat, les valeurs et les 23 oracles. Le lot ajoute les faits et la publication datée, la liquidation par poste puis les tests de rejeu, de frontières et le cas D1 de 2027. Le consommateur sera le lot UI. Aucun service à lancer pour le moteur. Vehicle Intelligence contrôle les qualifications et unités, architecture la compatibilité des versions, données et exploitation la péremption et les diagnostics sans pièces personnelles. Revue indépendante à organiser par le pilote sur le SHA livré.

Moteur et tests livrés pour revue sur `3ebd5c83` : 24/24 golden, 122/122 tests du package, sept gates locaux réussis. [Preuves, abstentions et retour arrière](../../docs/validation/TASK-0219.md#étape-b--lot-1). La revue indépendante de B et le lot UI restent ouverts.

## Étape B — lot 2

Base `80258047` (moteur intégré par PR 393). Développement web confié à GPT-6.2 Astra, Codex direct VPS, effort très élevé. Adapter la saisie au contrat ADR-0048, présenter les postes et leurs preuves dans le dossier, puis vérifier les cas DEFR à travers le formulaire. Calcul local, données synthétiques, aucune dépendance nouvelle. Contrôles de la voie complète et recette Chromium/WebKit consignés dans la [validation](../../docs/validation/TASK-0219.md#étape-b--lot-2). Revue indépendante sur la tête livrée à organiser par le pilote.

Code du lot 2 figé à `4ea9f063`. Recette locale réussie sur les huit gates, avec six références DEFR rejouées sur les deux navigateurs et 16 captures inspectées. La révision documentaire de livraison ajoute ces preuves. Statut du lot : prêt pour revue indépendante, acceptation ouverte.

Après la revue 2, la révision applicative est `a7290f89`. Le pilote conserve le dernier tour de revue de la PR 395. [Corrections, contrôles et captures](../../docs/validation/TASK-0219.md#étape-b--lot-2-revue-2-et-corrections).
