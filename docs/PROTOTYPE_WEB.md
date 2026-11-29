# Persistent web prototype — operations and recovery

Scope: TASK-0119 under [ADR-0032](decisions/ADR-0032-persistent-web-prototype.md). This is a local, loopback-only prototype using fabricated data. PostgreSQL remains authoritative, OpenSearch remains a rebuildable projection, and browser-saved searches and comparisons remain local to the browser. These instructions do not authorize production use, public exposure, or any real data source.

TASK-0119 is accepted for the isolated V1 prototype by [PR229's checkpoint](https://github.com/CleMeY15/auto-world/pull/229#issuecomment-6730265143); [the evidence record](validation/TASK-0119.md) preserves its earlier preacceptance results. TASK-0120 keyword-search acceptance is recorded separately in [its validation record](validation/TASK-0120.md). This runbook is not a production acceptance record.

Pour essayer la recherche, la fiche, le comparateur et les listes dans le navigateur, suivez la [recette utilisateur du prototype V1](RECETTE_PROTOTYPE_V1.md).

La [recette privée sur autofind.tech](operations/PRIVATE_RECETTE.md) prévoit sa propre instance et un build préfixé. Son état de mise en service figure dans la [validation TASK-0200](validation/TASK-0200.md).

## Fixed boundaries

- Use Node 22.23.2 and pnpm 10.15.0. Install with `pnpm install --frozen-lockfile`. Docker must be local and satisfy the existing OpenSearch `vm.max_map_count` requirement.
- The persistent web prototype is available only at `http://127.0.0.1:3111/demo`; its API binds only to `127.0.0.1:3211`.
- Ports 3100 and 3210 belong to the existing offline preview and its API. This prototype does not replace, proxy, or mutate them.
- Prototype mode is an explicit closed opt-in. It does not accept arbitrary upstream endpoints and has no fallback to the offline fixture or a remote backend.
- The seed contains exactly 1000 deterministic synthetic listings. Exactly 900 expose an authored synthetic vehicle description; every tenth listing deliberately exposes `description.status = "unavailable"`.
- Browser state uses the prototype-only keys `auto-world.prototype.favorites.v1`, `auto-world.prototype.saved-searches.v1` and `auto-world.prototype.saved-comparisons.v1`. It does not overwrite the offline preview's `auto-world.demo.*` keys. Browser storage is not server-side account persistence.

## Search words and local criteria

The existing « Recherche par mots » field matches whole words in current fictitious make/model labels, for example `alpha`. All words must match; case, accents, punctuation, word order and repetitions do not matter. It is not natural-language interpretation, a real-world catalog, alias/fuzzy matching or a search of historical descriptions. Combine words with the existing budget, mileage, make/model/year and sort controls, then explicitly select « Rechercher ».

Blank text keeps the V2 search path. Nonempty text uses the strict V3 search route with the same V2 result/provenance data. No SQL, index or seed migration is required. Invalid input stays editable; an unmatched word returns no results, never a broader search. Word searches do not include records whose current authored description is unavailable.

Saved searches and shared links retain accepted words, not later draft changes or frozen results. Loading them only fills the form; submit explicitly to search the current catalog. Existing saved searches and V1 links remain readable. A successful saved-search mutation writes envelope2 in the existing mode-specific key; merely opening the app does not migrate bytes. Older code preserves that newer format read-only. Do not delete local data to roll back.

## Start and seed a distinct project

From the repository root, start a new owned project and seed it once:

```sh
pnpm prototype:web:start --seed
```

The command builds the affected search and web packages, creates a distinct owned project named `aw-test-UUID`, applies the existing connector/search migrations plus additive search migration 2, starts the API on port 3211 and Next.js on port 3111, then prints JSON records. Save the exact `project` value from `prototype_application_project`. Readiness is established only when `prototype_application_ready` includes:

```json
{"port":3211,"webUrl":"http://127.0.0.1:3111/demo"}
```

The seed goes through the existing connector SDK and canonical store; it does not write directly to the search index. Running the same seed invocation against the same project is idempotent and preserves audited canonical history.

After Docker reports the containers healthy, the web controller waits up to 120 seconds (or the shorter project deadline) for all four usable-service probes. OpenSearch must be green/yellow and the S3 bucket must respond; container HTTP readiness alone is insufficient. Failed probe diagnostics are retained without credentials. The wait never resets data, reseeds the project, or relaxes a probe; expiration fails startup.

Do not pass `--no-consume`: the user-facing prototype requires the consumer to publish committed canonical state. Do not pass `--port`; TASK-0119 deliberately fixes the API at 3211.

## Répéter la recette avec un frontal séparé

Pour lancer uniquement la recherche du profil web dans un projet synthétique neuf, utiliser cette commande depuis la racine du dépôt :

```sh
pnpm prototype:web:api:start --seed
```

Réserver un espace réseau où le port 3211 est libre. Le contrôleur prépare le stockage du projet et ouvre l’API sur `127.0.0.1:3211`. Le frontal peut déjà occuper le port 3111. Conserver le nom fourni par `prototype_application_project` pour la reprise. L’événement `prototype_application_ready` indique que l’API écoute. La première publication des 1 000 annonces peut encore être en cours. Pour la recette, attendre que la recherche V2 renvoie les publications du guide. Le consommateur reste actif pendant l’essai.

Arrêter avec Ctrl+C. Pour reprendre avec les mêmes volumes, relancer `pnpm prototype:web:api:start --project aw-test-UUID` en remplaçant `aw-test-UUID` par le nom exact affiché. La reprise utilise les publications conservées. Pour retrouver l’interface locale incluse, arrêter d’abord le contrôleur puis reprendre ce projet avec `pnpm prototype:web:start --project aw-test-UUID`.

Cette commande utilise la pile de développement isolée. L’installation du backend de recette derrière la connexion du domaine suit le [dossier de mise en service](operations/PRIVATE_RECETTE.md).

## Stop without losing data

In the terminal running the prototype, press `Ctrl+C` once. The controller closes the owned Next.js process, API, consumer and database clients, then stops the project's services. It preserves PostgreSQL, OpenSearch, object-store and Redis volumes together with the private project state required for restart.

An exit code of 130 after `SIGINT`, or 143 after `SIGTERM`, records cooperative shutdown and is not by itself evidence of lost data. A hard kill cannot guarantee orderly client cleanup; keep the printed project name and use the restart procedure below.

If the owned Next.js process exits after `prototype_application_ready`, the controller closes the API and clients, stops the project, and reports `prototype_web_unexpected_exit` with exit code 1. Restart the printed project with `--project` and omit `--seed`. A cooperative signal received during shutdown retains its usual exit code.

If a crashed controller left services running, stop only that exact owned project after confirming no controller still owns it:

```sh
pnpm infra:stop -- --project aw-test-REPLACE-WITH-EXACT-UUID
```

Never use a wildcard, Docker-wide prune, or another worktree's project name.

## Restart the persistent project

Restart with the exact project name printed at first launch:

```sh
pnpm prototype:web:start --project aw-test-REPLACE-WITH-EXACT-UUID
```

Do not add `--seed` for a normal restart. The command reuses the retained canonical data and search projection, verifies the stored V2 profile before listening, and makes the same browser-local saved state visible in the same browser profile.

If a previous seed was interrupted before reaching a terminal committed state, the bounded recovery is to rerun the same owned project with the fixed idempotent seed:

```sh
pnpm prototype:web:start --project aw-test-REPLACE-WITH-EXACT-UUID --seed
```

Do not edit rows, outbox attempts, raw payloads, mapping metadata, or operation locks to force recovery.

## Profile and migration safety

Search migration 2 is additive: it introduces the V2 projection without modifying migration 1 or converting an existing V1 index in place. Historical V1 factories and payloads remain readable by their existing path.

Before seed, API listen, or web listen, the runtime compares the expected fixture, catalog, mapper, canonical-run/raw-reference metadata and recorded mapping/profile with the stored project. A project created with V1 or a different fixture/mapper is rejected. OpenSearch ownership metadata, sealing and document content are additionally verified during publication and reconciliation. There is no automatic profile conversion, destructive repair, or fallback to a different backend.

Use a fresh distinct project for a different profile. Preserve an incompatible project for diagnosis rather than resetting it as a shortcut.

## Explicit destructive reset

Reset is exceptional and destructive. It is permitted only for the exact locally owned `aw-test-UUID` after the prototype controller has stopped and the operator has verified the project name:

```sh
pnpm infra:status -- --project aw-test-REPLACE-WITH-EXACT-UUID
pnpm infra:reset -- --project aw-test-REPLACE-WITH-EXACT-UUID
```

`infra:reset` removes that project's owned data volumes while preserving backups. It destroys the persistent prototype data and cannot be used as evidence that restart or migration recovery works. It does not authorize deleting project state, unrelated Docker resources, backups, or another checkout's volumes.

## Bounded troubleshooting

### Port 3111 or 3211 is unavailable

Both launchers require loopback port 3211 in the project's network namespace. Only the full web launcher also requires port 3111. Leave an independently running frontend on 3111 when using the API-only launcher. If a required port belongs to another project, use a separate network namespace. If your own controller holds it, stop that controller cooperatively. After a failed start, use the project name printed by the launcher to [check its services](#startup-reports-prototype_web_start_failed) and resume the same project.

### Startup reports `prototype_web_start_failed`

Keep the preceding sanitized JSON records. Check the exact project's services:

```sh
pnpm infra:status -- --project aw-test-REPLACE-WITH-EXACT-UUID
```

Resolve a failed local dependency, Docker readiness issue, or port conflict, then restart the same project. Do not reset first: the retained state is the evidence needed to distinguish infrastructure failure from profile rejection.

### The project is rejected before readiness

Treat rejection before `prototype_application_ready` as intentional when the stored canonical or search profile differs. Confirm that the `aw-test-UUID` came from this TASK-0119 checkout. Start a new project for the current synthetic profile; do not edit profile fingerprints, migrations, raw-reference metadata or OpenSearch `_meta` values.

### The page loads but data is unavailable

The UI must show honest dependency-unavailable states; it must not silently switch to the offline fixture. Check project health with `infra:status`, stop the controller normally, then restart the same project. Docker may reassign an ephemeral published database/index port when a container restarts; reopening the controller resolves the current service addresses, as in TASK-0106. This prototype does not promise automatic hot rebinding of existing clients.

If the published index is missing, restart the exact project without `--seed`. After validating the stored profile, the ordinary consumer resumes any pending batch or verifies the retained publication once it acquires its startup fence. A healthy generation keeps its index name and revision. Confirmed loss triggers a bounded rebuild from PostgreSQL. Repeat the same search after the `published` signal. Its listing IDs, criteria and receipt-derived `dataAsOf` are preserved, including normal stale results.

An empty project without a publication or pending events stays idle. A temporary OpenSearch outage during verification backs off. A halted batch stays halted across restart. Inspect the fixed failure signals, correct the cause and use the existing operator-reviewed `reviewReplay` procedure before resuming consumption. See the [halt and reviewed replay instructions](validation/TASK-0105.md). Restart alone cannot authorize replay. Recovery time includes service startup and is measured separately from ADR-0030’s healthy commit-to-queryable budget.

### Saved searches or comparisons appear missing

Use the same browser profile and origin `http://127.0.0.1:3111`. Prototype saved state is namespaced local storage, not PostgreSQL data, and therefore does not follow the project to another browser profile or device. Do not copy values into the offline preview's `auto-world.demo.*` namespace.

### The retained synthetic results are marked stale

The seed is a fixed snapshot, not a live vehicle feed. Its original `dataAsOf` is preserved, so results eventually use the existing `projection_stale` state and omit a fresh exact count while remaining readable. Restart or idempotent reseed does not invent a newer observation time. This warning is not data loss; do not change timestamps or reset a retained project to hide it.

## Rollback and deferred qualification

Stop the persistent prototype normally and continue using the unchanged preview on ports 3100/3210. Roll back code, not a populated project: destructive in-place downgrade is refused, and a future schema change requires a new additive migration.

Rolling back the startup recovery code requires no data migration. Keep the project volumes. If the published index is lost again on the earlier version, ordinary restart will leave search unavailable until the projection is reconciled.

The TASK-0005 V1 image, scanner and admission qualifications remain deferred and non-production for this prototype milestone. TASK-0119 does not restart those qualifications, weaken their eventual controls, or grant production admission.

## Inspecter l’activité d’ingestion

Depuis le checkout qui possède le prototype en cours, reprendre le nom imprimé au démarrage et exécuter dans un second terminal :

```sh
pnpm --silent prototype:web:ingestion --project aw-test-REPLACE-WITH-EXACT-UUID
```

La commande lit PostgreSQL avec `aw_reader`. Le tableau JSON contient une ligne par périmètre connu de la source du manifeste synthétique. Une source enregistrée sans périmètre a `scopeId: null` ; un registre vide donne `[]`. Les quatre compteurs de `projections` décrivent les annonces dans leur état courant. `openRuns` compte les runs au statut SQL `running`, y compris un run interrompu encore ouvert.

`lastCompletedRunId` identifie le dernier run terminé dans l’ordre des baux d’ingestion du périmètre. `completedAt` est sa fin d’ingestion en UTC. Sans run terminé, les deux champs valent `null`. Un run terminé dont l’heure est inconnue conserve son identifiant et une date `null`. Si la lecture échoue, la commande retourne un code non nul. Vérifier le checkout, le nom du projet et la disponibilité de son PostgreSQL.

## Inspecter les valeurs distinctes de prix et de kilométrage

Depuis le checkout propriétaire du projet, reprendre son nom exact affiché au démarrage.

```sh
pnpm --silent prototype:web:observation-values --project aw-test-REPLACE-WITH-EXACT-UUID
```

Dans le tableau JSON, chaque ligne identifie une version d’annonce ayant plusieurs valeurs distinctes pour le même champ et la même devise ou unité. Pour `field: "price"`, `unit` désigne la devise et `distinctValues` contient les **unités monétaires mineures** du champ canonique `amountMinor` (par exemple `"2000000"` pour 20 000 EUR). Pour `field: "mileage"`, les valeurs sont les distances d’origine en `km` ou `mi`. Les chaînes décimales sont triées par valeur numérique. Une même valeur relevée à deux niveaux de confiance apparaît une seule fois.

La lecture porte sur les observations conservées des runs terminés de la source synthétique du manifeste, y compris les anciennes versions. Elle retourne les 100 premiers groupes dans l’ordre source, périmètre, annonce, version, champ et devise ou unité. À 100 lignes, il peut exister d’autres groupes. Un tableau vide signifie qu’aucun groupe ne correspond. En cas d’échec ou de coupure, la commande sort avec le code 1 et le diagnostic `prototype_observation_values_failed` sur stderr.
