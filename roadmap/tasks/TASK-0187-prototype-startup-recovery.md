# TASK-0187 — Retrouver les annonces après perte de leur index publié

P1 · prototype synthétique isolé · propriétaire application/recherche · branche `t3/prototype-startup-reconcile`, base `a705f5e6`. Exécution Codex gpt-6.2-astra, effort ultra. Revue et acceptation à la charge du coordinateur.

## Contrat et dépendances

L’opérateur redémarre le projet conservé sans réensemencer. Avec PostgreSQL intact et le seul index publié perdu, la recherche retrouve les mêmes identifiants, valeurs et résultats filtrés. La date reste celle du reçu canonique. Sur un projet sain, le pointeur et la révision restent identiques.

- [TASK-0105, projection et publication](https://github.com/CleMeY15/auto-world/pull/226) et [TASK-0106, cycle de vie et restauration](https://github.com/CleMeY15/auto-world/pull/227) sont acceptées pour ce prototype.
- [TASK-0119, profil web persistant](https://github.com/CleMeY15/auto-world/pull/229) et [TASK-0120, critères textuels](https://github.com/CleMeY15/auto-world/pull/231) fournissent le parcours opérateur.
- [ADR-0030](../../docs/decisions/ADR-0030-prototype-search-projection.md) et [ADR-0032](../../docs/decisions/ADR-0032-persistent-web-prototype.md) fixent l’autorité de PostgreSQL, les profils et la publication bornée. La tâche porte sur le démarrage du consommateur local. Une projection absente sur base vierge, le mode sans consommation, le refus de profil et la revue manuelle des lots en quarantaine gardent leur comportement.
- Projet Docker jetable créé par le scénario. Un seul index concret désigné par la publication de ce projet peut être supprimé. Aucune migration, source réelle, modification d’écran ou opération sur une installation déployée.

## Plan et vérification

1. Reproduire la perte et le redémarrage avec le contrôleur web ordinaire.
2. Appeler la réconciliation bornée au démarrage d’un consommateur applicable. Respecter verrou, lots en cours, backoff et arrêt sur quarantaine.
3. Vérifier le redémarrage sain et le passage HTTP 503 → 200 avec PostgreSQL conservé, ainsi que le chemin sans publication. Comparer l’inventaire paginé et les résultats filtrés. Mesurer le délai de reprise indépendamment du budget de publication en bon état.
4. Documenter le parcours dans le [guide opérateur](../../docs/PROTOTYPE_WEB.md) et soumettre la PR brouillon.

## Preuves locales

Sur la base `a705f5e6`, le contrôleur `scripts/prototype-web/server.mjs` a démarré le même projet jetable successivement avec `--seed`, puis deux fois sans seed. Le premier redémarrage a conservé exactement la publication PostgreSQL. Après suppression du seul index désigné par cette publication, le proxy web a rendu 503. Au redémarrage suivant, le contrôleur était prêt, la télémétrie comptait zéro événement pertinent en attente et le proxy rendait encore **503 au lieu de 200**.

Le critère de contrôle combine le mot normalisé `modele`, un plafond de 12 000 km et le tri par prix décroissant. La fixture compte 15 résultats pour ces critères. Un premier essai de préparation utilisait un mot sans résultat dans ce profil et s’est arrêté avant l’injection de panne.

Recette après installation figée et builds sérialisés de `@auto-world/search...` et `@auto-world/web...` :

```sh
node --conditions=auto-world-prototype --conditions=auto-world-demo scripts/prototype-web/startup-recovery.integration.mjs
```

Les ports fixes 3111 et 3211 étaient occupés sur l’hôte de validation. Pour les exécutions locales uniquement, les sockets de ces deux ports du test et de ses enfants ont utilisé le loopback distinct `127.0.0.187`. Les requêtes HTTP, le contrôleur, Next, les clients de données et la consommation étaient réels. En CI le scénario utilise les ports documentés sur son runner dédié.

Le 29 novembre 2026, le scénario corrigé a réussi sur un projet neuf, nettoyé en sortie. Le projet vierge est resté sans lot ni quarantaine. Le redémarrage sain a conservé intégralement la publication. Après perte, la même requête est passée de 503 à 200 en **43 385 ms** entre le lancement du contrôleur et la lecture filtrée réussie. Une seule nouvelle révision, 1 000 annonces et identifiants identiques, 15 résultats filtrés identiques, nombre de reçus inchangé. `dataAsOf` avant/après correspond au reçu PostgreSQL `2026-11-29T00:22:54.635Z`. Ce temps inclut la préparation des services et du web ; la mesure du budget de 60 s entre commit et lecture en bon état appartient au scénario de publication d’ADR-0030.

74 contrôles ciblés réussis (runtime application/web, préservation HTTP et snapshots, vérification OpenSearch, profil et workflow web). Ils couvrent notamment attente du verrou, backoff, arrêt sur blocage, profil refusé et `consume:false`. Build des dépendances de recherche et web, recompilation et typecheck du worker, ESLint des fichiers modifiés et `git diff --check` réussis. Statut : **validation locale ciblée réussie, revue indépendante et CI en attente**. Suites générales confiées aux workflows existants.

## Réponse OpenSearch illisible

La revue indépendante a reproduit un HTTP 200 à corps vide sur la lecture du mapping. Le transport signalait alors une divergence et pouvait déclencher une nouvelle publication. Le vérificateur lit désormais le mapping nommé de l’index. Un corps vide, une enveloppe malformée ou une réponse pour un autre index produit `search_unavailable`. Une réponse nommant effectivement l’index et son mapping permet de vérifier les métadonnées de génération.

La régression ciblée a échoué avant correction et réussi ensuite sur cinq réponses illisibles. Les 42 tests et sous-tests du transport et du runtime, la compilation TypeScript du worker et le lint des trois fichiers passent sur cette révision. Le scénario persistant vérifie aussi que la révision, l’index publié et le nombre de lots PostgreSQL restent identiques après un HTTP 200 vide puis une vérification saine. Cette dernière assertion est confiée à la CI de la nouvelle tête.

## Incident de CI pendant la préparation des 1 000 annonces

Le [job de projection sur `cf231fcd`](https://github.com/CleMeY15/auto-world/actions/runs/46206823922/job/141171314121) s’est arrêté avant la recherche et le calcul du p95. La préparation `integration-page-1000` a renvoyé `failed`. Le journal a conservé ce statut, sans le code ni la phase du SDK. Sur cette même révision, le [job web persistant](https://github.com/CleMeY15/auto-world/actions/runs/46206823927/job/141171381689) a vérifié le démarrage sain et retrouvé les 1 000 annonces, dont 15 résultats filtrés, en 46,901 s après redémarrage avec perte de l’index.

Dans la fixture de recherche, le délai par effet était de 1 s, minimum du délai de la requête (2 s) et de la politique synthétique (1 s). La préparation utilise maintenant les deux délais de 10 s déjà employés par le prototype applicatif pour ce même catalogue, dans la limite existante de 100 s par ingestion. Le reçu vérifie ces valeurs dans PostgreSQL. Si la préparation échoue, le journal indique le code et la phase définis par le SDK.

Avec le SDK et le magasin en mémoire, un délai de 1,25 s imposé au premier commit de page a donné `mutation_indeterminate` en phase `commit` sous l’ancien réglage. Le même scénario a terminé sous le nouveau. Cette expérience ne détermine pas la cause exacte de l’échec hébergé initial.

Sur le checkout corrigé, `pnpm prototype:search:test` a réussi ses 15 phases avec PostgreSQL et OpenSearch isolés, nettoyage compris. Le reçu local `a89b7494-75b2-4e47-9eae-7c135108d0be` mesure un p95 de 24,3 ms pour 50 recherches, sous le seuil de 500 ms. Le lint ciblé et le contrôle de syntaxe passent. Le retour arrière de cet ajustement se limite au scénario d’intégration.

Sur le commit `62b48e0e`, les 15 phases du job GitHub de projection ont réussi, nettoyage compris. Le reçu confirme un délai effectif par opération de 10 s pour la préparation des 1 000 annonces et de 1 s pour le retrait ordinaire. Le p95 de l’API est de 15,77 ms sur 50 recherches. [Reçu GitHub Actions](https://github.com/CleMeY15/auto-world/actions/runs/46208531694/artifacts/15288603754)

L’actualisation sur `main@3871f983` intègre la validation de marque et modèle V2/V3 de TASK-0182. Le consommateur, le transport OpenSearch et les scénarios d’intégration de reprise et de projection sont identiques à ceux de `62b48e0e`. La compilation TypeScript du prototype de recherche et les 54 tests et sous-tests ciblés du runtime, du transport et des ports de lecture passent sur cette base.

## Reprise après la sortie inattendue du serveur web

Le parcours local réunissant #334 (`cbc9cbcf`) et #326 (`bf640f74`) a exercé l’arbre `293400e654673c5c9796dad86512334814ff2dff` sur un projet Docker synthétique neuf. La perte de son index a provoqué un HTTP 503. L’arrêt forcé de l’enfant Next.js a déclenché un seul arrêt des quatre services sous le verrou du projet. Le contrôleur a terminé avec le code 1.

Le redémarrage ordinaire du même projet, sans réensemencement, a rendu HTTP 200 en 44,203 s. Les 1 000 annonces, leur ordre, les 15 résultats filtrés et le `dataAsOf` PostgreSQL ont été retrouvés. La publication est passée de la révision 1 à la révision 2. L’essai a utilisé un loopback distinct pour les sockets web et API et a vérifié le nettoyage du projet. [Qualification de la jonction](https://github.com/CleMeY15/auto-world/pull/334)

## Qualification sur main

Les cinq workflows du push sur `main@b1780dab` ont réussi à la première tentative. La fusion et la source `7ef87720` partagent l’arbre `53cd09892e50fbedab90946a430620ce171605f3`. [Fusion](https://github.com/CleMeY15/auto-world/commit/b1780dabaaacf20c583c42ba6dd30cdcfd60d570) · [CI](https://github.com/CleMeY15/auto-world/actions/runs/46214590655) · [Outillage](https://github.com/CleMeY15/auto-world/actions/runs/46214590647) · [Projection](https://github.com/CleMeY15/auto-world/actions/runs/46214590604) · [Application et reprise](https://github.com/CleMeY15/auto-world/actions/runs/46214590596)

Après la perte de l’index du prototype synthétique, le redémarrage ordinaire a rétabli la recherche en **31,077 s**. Le scénario a retrouvé les 1 000 annonces et les 15 résultats filtrés, dans le même ordre, avec le même `dataAsOf` PostgreSQL (`2026-11-29T02:14:32.227Z`). [Mesure du prototype web persistant](https://github.com/CleMeY15/auto-world/actions/runs/46214590656/job/141195663029)
