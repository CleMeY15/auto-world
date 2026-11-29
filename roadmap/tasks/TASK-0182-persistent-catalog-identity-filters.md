# TASK-0182 — Valider la marque et le modèle avant la recherche persistante

P1 · Implémentation validée localement · Revue indépendante favorable · Neuf jobs réussis sur la source `d25dc8fd` · Intégration en cours. Codex gpt-6.2-astra / ultra, branche `t3/persistent-catalog-identity-filters`, base `179c386a94439e5b9ac06ba17eb8395bf0e70d2c`.

Le prototype persistant utilise le catalogue de la projection V2 pour les deux ports. Le contrat V2 définit la validité de la paire marque/modèle et V3 y ajoute la recherche par mots. [Projection](../../docs/decisions/ADR-0030-prototype-search-projection.md) · [Contrat V2](../../docs/decisions/ADR-0020-synthetic-listing-description-v2.md) · [Contrat V3](../../docs/decisions/ADR-0033-keyword-search.md)

## Plan et critères

1. Reproduire le défaut sur les deux routes POST Fastify avec les ports persistants, une publication synthétique et un transport injecté.
2. Vérifier les identifiants dès que la requête est parsée, sur la release validée à la construction du port. Une marque inconnue, un modèle inconnu ou un modèle d’une autre marque doit produire HTTP 400 `invalid_query` avant lecture de l’index. Un modèle sans marque conserve la même erreur.
3. Vérifier sur une deuxième release qu’une marque seule ou une paire valide sans annonce peut donner HTTP 200 avec zéro résultat. Le texte V3 sans correspondance doit transmettre une liste vide de modèles au moteur et rendre le même résultat vide.

## Preuves locales

Node 22.23.2, pnpm 10.15.0. Le test étend la fixture de taxonomie avec une marque et un modèle propres à la deuxième release et utilise la référence correspondante dans la publication. [Test Fastify](../../services/search/test/read-port-v2.test.mjs)

- Avant correction, chacune des deux routes rendait HTTP 200, `state: complete` et `totalCount: 0` pour `make_unknown`, pour `model_unknown` avec Aurora et pour la paire Aurora/Boréal. Le modèle orphelin était déjà rejeté.
- Après correction, les six requêtes rendent HTTP 400 `invalid_query`, comme lors du contrôle Fastify en mémoire. Le test persistant vérifie le code et la version de l’enveloppe. Pour chacun des quatre refus sur chaque route, les compteurs de lecture de la publication et de requêtes à l’index restent à zéro. Les cinq recherches valides transmettent les critères au moteur une fois et rendent zéro résultat.
- `node --conditions=auto-world-prototype --conditions=auto-world-demo --test --test-name-pattern='HTTP identity' services/search/test/read-port-v2.test.mjs` après build — 10 tests réussis, sous-tests inclus.
- `pnpm --filter @auto-world/search lint`, `pnpm --filter @auto-world/search typecheck` et `pnpm --filter @auto-world/search test` réussis. La commande de test construit l’API Fastify et le paquet recherche, prototype compris, puis exécute ses 67 tests, dont les régressions de curseur et d’annulation. Les contrôles hébergés relèvent du coordinateur.

## Impact et retour arrière

Les refus passent par la télémétrie HTTP existante avec le code fermé `invalid_query`. La validation utilise uniquement la taxonomie synthétique déjà chargée et précède les accès PostgreSQL et OpenSearch. Le lot porte sur le port de lecture et ses tests. Revenir sur le commit du lot suffit, sans migration ni réindexation. Validation locale avec transport injecté, sans navigateur, pile de services ni déploiement.

## Qualification de la branche

Le job `checks` a exercé quatre rejets HTTP 400 par route. Pour ces huit refus, les compteurs de lecture de publication et de recherche dans l’index sont restés à zéro. Les cinq recherches valides ont renvoyé HTTP 200 avec un résultat vide et un appel à l’index chacune. Ce scénario utilise Fastify avec des transports injectés. [Journal du job](https://github.com/CleMeY15/auto-world/actions/runs/46203871429/job/141161944888).

Sur la base intégrée `29222299`, les dix tests et sous-tests HTTP ciblés ont réussi après la compilation de l’API et de la recherche. La CI vérifie la nouvelle tête de branche avant fusion.

## Qualification sur main

Les cinq workflows du push sur `3871f983` ont réussi au premier essai, soit neuf jobs. Les deux routes Fastify ont refusé huit combinaisons invalides avant toute lecture de publication ou d’index. Les cinq recherches valides ont rendu HTTP 200 avec zéro résultat. [Preuve Fastify](https://github.com/CleMeY15/auto-world/actions/runs/46208722603/job/141177323763) · [Projection](https://github.com/CleMeY15/auto-world/actions/runs/46208722587) · [Prototype persistant](https://github.com/CleMeY15/auto-world/actions/runs/46208722749)
