# TASK-0193 — Conserver les résultats synthétiques qui vieillissent pendant une recherche

## Brief / Definition of Ready

P1 · Prototype synthétique V1 · Proposition pour contre-revue. Exécutant Codex gpt-6.2-astra, effort ultra, checkout dédié `codex/task-0193-search-transit` créé depuis `origin/main` à `3871f983`. Le coordinateur porte la contre-revue des frontières d’autorité et du contrat, la CI et l’intégration.

Sur #337, le catalogue répond 200. La recherche V2 part à 01:05:34.000Z et reçoit en 43,603 ms huit annonces en état `complete` au 29 novembre 2026 à 01:04:34.037Z. À la réception, le navigateur rejette ces octets et affiche « Recherche indisponible ». L’utilisateur doit pouvoir consulter et comparer les huit annonces, lire l’avertissement de fraîcheur et réutiliser ses critères. [Trace du job WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46208877056/job/141179393666)

Le lecteur synthétique et la projection persistante datent déjà leur lecture. Le lot concerne Fastify, le proxy Next, le client Web et la capture des critères des recherches POST V2/V3. Le risque est d’accepter une page invalide en retirant son total avant contrôle. [Fraîcheur et curseurs](../../docs/decisions/ADR-0013-demo-search-contract.md) · [Frontière HTTP](../../docs/decisions/ADR-0016-synthetic-web-flow.md) · [Contrat V2 clarifié](../../docs/decisions/ADR-0020-synthetic-listing-description-v2.md) · [Réponse V3](../../docs/decisions/ADR-0033-keyword-search.md)

## Plan et critères d’acceptation

1. Mesurer chaque appel depuis le départ effectif vers le lecteur ou le serveur amont, jusqu’à la disponibilité du résultat ou du corps. À 60 000 ms inclus, garder l’état original. Quand la limite tombe dans cet appel, valider le DTO original à la dernière milliseconde fraîche avant de rendre la page ancienne sans total.
2. Conserver ordre, instant source, release, curseur et corrélation HTTP. Refuser les erreurs de forme, de total, de raison, de provenance et de route, un instant futur à réception et une déclaration fraîche déjà expirée au départ. Garder les contrôles de détail et les issues d’annulation.
3. Capturer les critères de la page acceptée à son instant de réception. Vérifier les frontières sur des horloges injectées et rejouer les octets CI dans WebKit avec une seule soumission.

## Preuves locales

- Le corps du job fait 14 437 octets, SHA-256 `97c25425923087bb15c94ad47808104b870405d26d680e630e0ba96182697a05`. Le parseur ponctuel l’accepte à 01:05:34.037Z et le refuse à .038Z. Sur ces mêmes octets, un appel démarré à .037Z et reçu à .038Z rend exactement le DTO initial avec `state: stale`, `reason: projection_stale` et le total retiré. Démarré à .038Z, il le refuse.
- Rejeu WebKit sur le build Next local, à 390 × 844 et 1440 × 900. Le navigateur reçoit les corps catalogue et recherche de la trace, avec départ fixé à .000Z et réception à .043Z. Huit cartes, avertissement ancien, total masqué, enregistrement de recherche disponible, comparaison de deux résultats et un seul POST par parcours. Inspection visuelle des deux vues.
- Les tests à horloge contrôlée couvrent le seuil inclus, le franchissement par une page complète ou partielle, le refus après expiration, les pages futures, les incohérences du DTO et le recul d’horloge. Fastify exerce les deux POST avec un port injecté. Le proxy et le client exercent séparément le franchissement pendant leur appel, la conservation du curseur et des critères d’identité/texte et le cas où la capture suit une réception fraîche à la limite. [Contrat](../../packages/demo-search-contract/test/v2.test.mjs) · [API](../../services/api/test/http-v2.test.mjs) · [Proxy et client](../../apps/web/test/demo-protocol.test.mjs)
- Node 22.23.2 et pnpm 10.15.0. Après `pnpm install --frozen-lockfile --offline`, exécuter `lint`, `typecheck`, `test` et `build` pour les filtres `@auto-world/demo-search-contract`, `@auto-world/api` et `@auto-world/web`, avec le build préalable de `@auto-world/design-system` pour le Web. Tests unitaires et intégration locale réussis pour le contrat (40), Fastify (58) et le Web (162). Audit de dépendances et contrôle des secrets réussis. La qualification navigateur locale est le rejeu WebKit ciblé.

## Contre-revue de la pagination et de la compatibilité Web

Le scénario part d’un instantané avec un résultat, un total de trois et un curseur. Avant correction, une dernière page apportant seulement le deuxième résultat était rejetée à 60 000 ms et acceptée à 60 001 ms. Le paginateur conserve désormais le total connu de cet instantané pour vérifier les curseurs suivants, même si le lecteur ou le proxy a déjà rendu les résultats en état `stale`. Un suffixe incomplet ou un curseur supplémentaire après le troisième résultat est refusé. Une fin cohérente affiche les trois résultats et masque le total si l’instantané est devenu ancien. Une nouvelle recherche réinitialise ce contrôle.

La capture des critères accepte toujours deux arguments. L’application lui passe explicitement l’instant de réception de la recherche. Un lecteur de fiches peut conserver la forme historique de son succès. Les deux régressions ont été constatées avant correction. Après correction, 52 tests ciblés protocole, pagination et recherches enregistrées passent, ainsi que le lint ciblé, le typecheck et le build web. Un appelant TypeScript antérieur avec lecteur injecté et un appelant utilisant le nouvel instant de réception ont aussi été compilés avec les types stricts. [Tests de pagination](../../apps/web/test/demo-protocol.test.mjs) · [Capture des critères](../../apps/web/test/demo-saved-searches.test.mjs)

## Exploitation et retour arrière

Le lecteur reste autorité sur le watermark. Les horodatages utilisés pour borner l’appel proviennent de l’horloge locale du consommateur. La télémétrie existante couvre le statut HTTP et l’issue UI `stale`. Aucun en-tête, stockage, migration ou mécanisme de relance ajouté. Revenir sur le commit du lot restaure les validations ponctuelles. La qualification CI de la source, la revue indépendante et l’intégration restent à la charge du coordinateur.
