# TASK-0204 — Mesurer le stock utile avant d'étendre la recherche

## Brief / Definition of Ready

- **Statut : DRAFT, non exécuté. Priorité P1**, voie diagnostic produit/données de [EPIC-001](../epics/EPIC-001-buyer-decision.md). Première action : faire accepter le périmètre et le protocole de mesure avant de déclarer READY. Ce cadrage n'est pas le diagnostic.
- Résultat : décider quels champs, segments et marchés renforcer pour qu'une recherche rende plusieurs choix pertinents et comparables, y compris pour un import.
- Dépendances : contrats de [source registry](../../packages/source-registry/README.md), [catalogue](../../docs/decisions/ADR-0037-private-postgres-catalog.md), [données](../../docs/data/DATA_PLATFORM.md), [DoD](../../docs/DEFINITION_OF_DONE.md). Base de référence à revalider au démarrage : `main@6dcc3e155cae350907ea7a0808b5db5f4cc54a78`. 0200/0199 ne sont pas des dépendances du diagnostic isolé ; aucune lecture réelle n'est déduite d'ADR-0028.
- Responsable à affecter : Codex données/produit ; reviewer distinct pour périmètre, dénominateurs et interprétation. Modèle/effort de réalisation : non sélectionnés ; les consigner avant exécution.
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
