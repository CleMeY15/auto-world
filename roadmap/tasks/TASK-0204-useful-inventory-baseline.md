# TASK-0204 — Mesurer le stock utile avant d'étendre la recherche

## Brief / Definition of Ready

- **Statut : IN_PROGRESS au 14 décembre 2026. Protocole et référence synthétique livrés ; référence réelle Le Parking mesurée le 7 décembre (PR 403, [validation](../../docs/validation/TASK-0204.md#référence-réelle-le-parking--7-décembre-2026)). Nouvelle mesure attendue après le premier cycle complet de collecte continue. Priorité P1**, voie diagnostic produit/données de [EPIC-001](../epics/EPIC-001-buyer-decision.md).. L’instruction de développement autonome du 30 novembre autorise le diagnostic isolé ci-dessous ; la référence de stock réel reste non mesurée.
- Résultat : décider quels champs, segments et marchés renforcer pour qu'une recherche rende plusieurs choix pertinents et comparables, y compris pour un import.
- Dépendances : contrats de [source registry](../../packages/source-registry/README.md), [catalogue](../../docs/decisions/ADR-0037-private-postgres-catalog.md), [données](../../docs/data/DATA_PLATFORM.md), [DoD](../../docs/DEFINITION_OF_DONE.md). Base de référence à revalider au démarrage : `main@6dcc3e155cae350907ea7a0808b5db5f4cc54a78`. 0200/0199 ne sont pas des dépendances du diagnostic isolé ; aucune lecture réelle n'est déduite d'ADR-0028.
- Responsable/auteur : coordinateur Codex gpt-6-astra/ultra, checkout d’intégration propriétaire ; reviewer distinct pour dénominateurs et interprétation après réalisation. L’inventaire préalable Codex gpt-6.2-sol/high a identifié les trois publications du harness et les champs absents.
- Périmètre : construire le protocole sur fixtures, puis lecture agrégée des seuls lots déjà autorisés via l'accès prévu. Si cette lecture n'est pas disponible, livrer le protocole et indiquer la référence réelle manquante ; ne pas conclure sur la couverture courante.
- Exclusions : nouveau collecteur, activation source, export brut de données privées, extraction de prix depuis le texte historique, remédiation automatique ou instrumentation utilisateur.
- Risque : chiffres trompeurs par doublons, droits expirés ou mélange des périmètres. Ressources : checkout dédié ; aucun port, service, migration ou arrêt de processus nécessaire pour le protocole. Requêtes réelles à borner après revue du plan ; ne pas changer les privilèges du lecteur.
- Budget : inconnu ; réévaluation après deux essais sans information nouvelle. Fichiers attendus : protocole et futur `docs/validation/TASK-0204.md`, éventuel outil de mesure isolé et ses tests dans un périmètre à figer avant READY.

## Acceptation et vérification

| Critère observable | Contrôle prévu / cas limite | Preuve attendue |
| --- | --- | --- |
| Dénominateurs exacts | Fixer instant, droits, lots, sources, marchés et segments ; distinguer publication, offre active et véhicule résolu | Protocole reproductible et totaux réconciliés ; non-résolus séparés |
| Couverture des champs utiles | Prix structuré/devise, année, km, localisation, photo autorisée, origine et données nécessaires au coût d'import ; cas null, zéro valide, valeur invalide | Effectif renseigné/valide/inconnu et dénominateur pour chaque champ ; aucune moyenne masquant les segments |
| Fraîcheur interprétable | Distinguer dernière observation, première découverte et indexation ; date absente/future, lot expiré, retrait | Distribution d'âge et inconnus ; SLO proposé par source, pas de fraîcheur inventée |
| Retraits respectés | Fixtures avec un lot expiré et un lot révoqué ; aucune mutation du registre réel | Résultats des mesures exclus du périmètre actif et vérification de non-exposition prévue pour le lot de code concerné |
| Intentions acheteur représentatives | Dix scénarios explicitant budget, véhicule, année/km, pays, destination et provenance du besoin ; zéro résultat, prix absent, devises différentes | Mesure par scénario sur fixtures ou échantillon autorisé annoté manuellement, avec identité indéterminée explicite ; uniques agrégés non mesurés avant rapprochement qualifié. Objectif 8/10 avec deux candidats discuté après référence, jamais présumé atteint |
| Décision exploitable | Comparer lacunes de champs, manque de stock, fraîcheur et recherche | Trois correctifs/segments prioritaires justifiés par les mesures, dépendances et portée synthétique/réelle explicites |

## Plan d'exécution et commandes

1. Figer fixtures, segment, demandes et requêtes autorisées ; compléter les fichiers et commandes exactes dans ce brief avant READY. Définir le plafond de temps/volume de lecture à partir de l'environnement disponible.
2. Vérifier le protocole sur les cas limites ; mesurer le périmètre réel uniquement avec l'autorité existante, sans exporter les annonces. Relier les résultats à l'instant de mesure et aux révisions des contrats.
3. Faire relire dénominateurs, inconnus et conclusions ; consigner la référence puis proposer le prochain lot complet de recherche, données ou import.

Documents seuls : liens, cohérence, `git diff --check` et `node scripts/check-secrets.mjs`. Si un outil est ajouté : lint, types, tests et build des packages concernés, cas limites ci-dessus et tous les gates CI imposés. Aucun test artificiel recopiant la prose. La validation utilisera le [modèle](../../docs/validation/TEMPLATE.md) ; source/PR/main et mesures sur fixtures/réelles seront distingués.

## Exploitation et livraison

Pas de nouvelle UI : états, captures et tests d'interface non applicables à ce diagnostic. Le rapport alimente les états de données manquantes du futur parcours. Aucune mesure utilisateur collectée. Consigner durée et volume des lectures sans contenu d'annonce, identité ou secret ; conserver uniquement les agrégats autorisés. Retour arrière : retirer le protocole/outil, sans modification de données. Le premier diagnostic ne marque aucun marché ni aucune source « prêt pour production ».

## Périmètre figé avant implémentation — 30 novembre 2026

- Extraire sans changer leurs valeurs les trois lignes du harness dans `apps/web/test/fixtures/private-catalog.mjs`, consommées par le navigateur et le diagnostic. Un constructeur rend des copies indépendantes pour les mutations de tests.
- Outil purement synthétique `scripts/useful-inventory-baseline.mjs`, sans réseau, sans accès SQL ou acceptation de fichier privé. Il refuse un périmètre autre que `synthetic`. Les métadonnées de droit/lot/rétention ajoutées aux fixtures sont des déclarations fictives de test, jamais une autorité de production. Il ne remplace aucun contrôle de source registry.
- Tests `tests/useful-inventory-baseline.test.mjs` : admission fictive absente/expirée/révoquée/retrait, exact duplicata vs conflit sans fusion, null/zéro/invalide/devise, capture/export et date future, pays de vente distinct du territoire de permission, intentions non satisfaites sans relaxation.
- Instant de référence fixé : `2026-11-30T12:00:00.000Z`, fenêtre de fixture seulement. Dénominateur de couverture : offres source distinctes, admises dans cette simulation et sans conflit de lignes. Conflits et lignes exclues restent comptés séparément. Véhicules uniques, première découverte, date d’indexation et référence réelle : non mesurés. Ventiler source/lot/pays de vente/segment, y compris inconnus.
- Dix intentions synthétiques dérivées des trois objectifs du propriétaire ; elles ne sont pas un échantillon de demandes utilisateurs ni un corpus de véhicules distincts annoté. Mesurer des offres candidates, laisser l’objectif 8/10 véhicules distincts non évalué. Les seuils d’âge servent à décrire, pas à inventer un SLO.
- Commandes exactes : `node --test tests/useful-inventory-baseline.test.mjs`, `pnpm exec eslint scripts/useful-inventory-baseline.mjs tests/useful-inventory-baseline.test.mjs apps/web/test/fixtures/private-catalog.mjs --max-warnings=0`, `node scripts/useful-inventory-baseline.mjs`. Artefact synthétique : `docs/validation/artifacts/TASK-0204/baseline.json`. Aucun build/type TS pour ces modules `.mjs` ; gates globaux et navigateur après intégration du harness restent requis.
- Lecture réelle non exécutée par cette tranche ; pas d’export, de collecte ou d’affirmation de couverture réelle. La validation doit le dire et prioriser les lacunes du contrat, non conclure sur l’inventaire hébergé.

Réalisation locale et corrections de revue : [validation](../../docs/validation/TASK-0204.md), seize tests et artefact reproductible. Référence synthétique seulement ; lecture réelle et gates intégrés/source/main non acquis.

## Tranche Le Parking du 7 décembre 2026 — IN_PROGRESS

Responsable développement GPT-6.2 Astra, Codex direct VPS, effort très élevé. Base `main@7071006a`, protocole revu (16 tests), ADR-0045/0046 et migrations 001–007. Autorisation du propriétaire du 7 décembre limitée à une mesure agrégée après revue par le pilote. Ce lot construit et teste uniquement l’outil.

Plan figé : réutiliser les dix intentions, résoudre le droit de publication, parcourir la projection unique dans un instantané en lecture seule, qualifier les observations et les permissions auxiliaires, réconcilier effectifs, exclusions, champs, vendeurs et scénarios. Vérifier les bornes temporelles, l’absence de données individuelles et la fermeture en cas de mauvais rôle ou transaction. Ressources : PostgreSQL 17 jetable isolé par socket, aucun port publié ; lint, types, tests, secrets en série. Revue indépendante et mesure réelle à la charge du pilote. [Exploitation](../../docs/operations/USEFUL_INVENTORY_MEASURE.md).

Extension du 7 décembre, base `ff329bdc`. Le propriétaire choisit le login dédié
`aw_inventory_measure` pour la mesure complète. Développement GPT-6.2 Astra,
effort très élevé, sur PostgreSQL 17 jetable. Vérifier le rejeu, les dix SELECT,
le refus des écritures et du schéma Leboncoin, puis le retrait du rôle avant les
quatre contrôles du dépôt en série. Le pilote soumet le SQL au propriétaire.

Après revue 2, la qualification porte sur les colonnes utiles de neuf relations,
le retrait indépendant du credential, le pré-contrôle HBA et le coût sous quotas.
Le troisième et dernier tour reste au pilote, puis D1 au propriétaire avant
installation. [Revue 2 et corrections](../../docs/validation/TASK-0204.md#revue-2-et-corrections).

## Mesure après le premier cycle continu — 16 décembre 2026

Le premier cycle complet de collecte continue ([TASK-0222](TASK-0222-leparking-continuous-collection.md), [ADR-0050](../../docs/decisions/ADR-0050-leparking-collecte-continue.md)) s'est terminé le 14 décembre au soir : 1 995 311 annonces vues, catalogue de 1 999 362 annonces. Le propriétaire a demandé le 16 décembre d'enchaîner cette mesure. Pilote : Claude Opus 5.5. Base `main@8055e60c`, cadrage sur `t3/task-0227-0204-briefs`.

**Lot A — adapter l'outil à la collecte continue (approuvé en revue 3 le 16 décembre 2026, voir la [validation](../../docs/validation/TASK-0204.md#revues-indépendantes-du-lot-a)).** Auteur GPT-6.3 Astra, Codex direct VPS, effort élevé, worktree T3 dédié, PostgreSQL 17 jetable par socket. Aucun accès à la base réelle.

1. **Comparaison de deux rapports.** Nouveau script pur `scripts/useful-inventory-compare.mjs` : lit deux rapports JSON produits par `useful-inventory-leparking.mjs` (chemins en arguments) et rend l'écart par compteur (effectifs, exclusions, champs, fraîcheur, intentions, segments publiés), en valeur et en points de pourcentage. Sans réseau ni SQL. Refuse deux rapports de sources ou de schémas différents. Champs absents de l'ancien rapport : `not_comparable`, jamais zéro.
2. **Cycle continu.** L'indicateur `sightings` s'appuie aujourd'hui sur le dernier `run` complet, qui ne décrit plus la collecte continue. Le remplacer, quand les droits le permettent, par le dernier `sweep` complet (`listing.sweep_cycle`) : offres revues dans ce cycle, conservées sans être revues, inconnues.
3. **Retraits.** Compter les annonces retirées (`listing.withdrawn_at`) par âge du retrait (1, 7, 30 jours, plus), sans les remettre dans le dénominateur des offres actives.
4. **Changements de prix.** Pour les offres qualifiées, compter celles dont le prix courant diffère du précédent prix observé (`observation.price_eur` via `page.observed_at`) : baisses, hausses, inchangées, inconnues, et distribution agrégée de la variation relative par tranches. Groupes de moins de cinq offres fusionnés comme aujourd'hui.
5. **Droits.** Les points 2 à 4 suivent le schéma existant de `readPermissions` : un droit absent donne `unavailable`. Les colonnes nécessaires sont ajoutées à l'allowlist de `scripts/ops/inventory-measure/role.sql` (et retirées par `revoke.sql`) ; ce changement de rôle est soumis au propriétaire avant toute installation.
6. **Bornes.** Conserver la transaction en lecture seule, `statement_timeout` de 15 s et `transaction_timeout` de 5 min ; prouver la tenue sur un jeu jetable de 2 millions d'annonces et 3 observations en moyenne, ou proposer des bornes motivées.

Fichiers attribués : `scripts/useful-inventory-leparking.mjs`, nouveau `scripts/useful-inventory-compare.mjs`, `tests/useful-inventory-leparking.postgres.mjs`, nouveau `tests/useful-inventory-compare.test.mjs`, `scripts/ops/inventory-measure/role.sql`, `revoke.sql`, `docs/operations/USEFUL_INVENTORY_MEASURE.md`, section « Mesure du 16 décembre — lot A » de la [validation](../../docs/validation/TASK-0204.md). Gates : `node --test tests/useful-inventory-compare.test.mjs`, suite PostgreSQL de l'outil, ESLint sur les fichiers modifiés (`--max-warnings=0`), `pnpm secrets:check`, `git diff --check`, en série.

**Lot B — mesure réelle (en attente d'accord).** Exploitation par le pilote après intégration du lot A, revue indépendante et accord nommé du propriétaire pour installer le rôle, lancer la mesure agrégée et retirer le rôle. Livrable : rapport daté, comparaison avec la référence du 7 décembre (799 988 offres) et trois priorités justifiées. Aucune annonce exportée.
