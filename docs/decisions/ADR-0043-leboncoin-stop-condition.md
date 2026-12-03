# ADR-0043 — Voie Leboncoin hors du périmètre de l'équipe T3

Statut : **DÉCIDÉ par le propriétaire**, 2 décembre 2026.
Contexte : [audit du 2 décembre](../audit/AUDIT-2026-12-02.md#constat-bloquant--la-voie-leboncoin).

## Décision

Le scraper, le catalogue membre Leboncoin et leurs services restent en l'état, sous la responsabilité du propriétaire. Celui-ci considère la collecte autorisée, sur la base de la lettre `LB-ACC-2025-00847` (valable jusqu'au 15 novembre 2027) et d'un accès par ScraperAPI. L'équipe T3 ne modifie pas cette voie et ne la développe pas : `services/scraper/`, `docs/legal/`, `connectors/leboncoin-spike/`, `services/private-catalog/`, le catalogue `apps/web/src/app/catalogue/` et les services du VPS qui les exploitent. Le reste de la roadmap ne dépend pas d'elle.

## Constats datés de l'audit (2 décembre 2026)

- La lettre d'autorisation n'est pas signée, et aucune vérification auprès de Leboncoin par un canal indépendant de la lettre n'est consignée.
- La lettre décrit une API fournie par Leboncoin, mais le code récupère les pages HTML via ScraperAPI en contournant la protection anti-robot du site.
- Le candidat canonique `src_leboncoin_fr` du registre est désactivé. Le registre local du scraper déclare `permitted_crawl`.

Ces constats ne déclenchent aucune action. Ils restent consultables si le propriétaire souhaite qualifier la source dans le registre canonique.

## Conséquences

- Aucun agent n'écrit, ne corrige ni n'étend de code dont le but est de contourner une protection anti-robot, un contrôle d'accès ou une limite de débit ([AGENTS.md](../../AGENTS.md)).
- Les PR 361 à 363, rattachées au catalogue Leboncoin, sont mises de côté avec cette voie.
- Les nouvelles fonctionnalités s'appuient sur des données que l'acheteur apporte lui-même ([TASK-0209](../../roadmap/tasks/TASK-0209-listing-copilot.md)), sur des règles officielles ([TASK-0210](../../roadmap/tasks/TASK-0210-registration-cost-engine.md)) et sur les fixtures synthétiques.

## Révision

Le propriétaire peut à tout moment confier cette voie à l'équipe par une nouvelle décision consignée ici.
