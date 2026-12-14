# TASK-0206 — Comparer directement depuis les résultats

## Brief / Definition of Ready

- Statut : **IN_REVIEW — [validation locale](../../docs/validation/TASK-0206.md) prête pour la revue indépendante**, P1, EPIC-001/J2. Autorisation autonome du propriétaire le 30 novembre 2026 ; livraison/acceptation en attente.
- Parcours : sélectionner deux ou trois offres sur les résultats → comparer sans passer par les favoris → voir différences, inconnus, sources et dates → retrouver la liste et sa position. Ajouter aux favoris reste une action distincte.
- Dépendances : recherche/favoris/comparaison, [Le Parking](../../docs/decisions/ADR-0046-private-catalog-leparking.md), [bibliothèque membre](../../docs/decisions/ADR-0041-member-library.md) intégrée avec [0208](../../docs/validation/TASK-0208.md) par la PR 406, [ADR-0038](../../docs/decisions/ADR-0038-private-catalogue-favorites.md), [ADR-0040](../../docs/decisions/ADR-0040-buyer-decision-first-slice.md), [UX](../../docs/PRODUCT_UX.md), [DESIGN](../../DESIGN.md), [DoD](../../docs/DEFINITION_OF_DONE.md). Ne regroupe aucun véhicule ; les corpus de déduplication restent une autre dépendance.
- Responsable : pilote Claude Opus 5.5, développement GPT-6.3 Astra (Codex direct VPS, high) en worktree T3 isolé. Reviewer distinct en lecture seule. Frontière sensible : admission et rotation de session pendant la comparaison ; revue approfondie nécessaire.
- Base : `origin/main@f02f4859`. Fichiers attribués : `apps/web/src/app/catalogue/page.tsx`, nouveaux contrôleurs/composants/styles de comparaison directe, `apps/web/src/app/catalogue/favoris/comparison.tsx` et `comparison.css`, route `favoris/lecture/route.ts`, `apps/web/src/catalogue/favorites.ts`, tests Node dédiés/existants du DTO, `apps/web/test/catalogue-direct-comparison-browser.mjs`, adaptation minimale de `apps/web/test/private-catalog-browser.mjs`, fiche et validation 0206.
- Hors propriété : fiche `[id]`, budget, `format.ts`, fixtures communes, docs autres tâches. Prévenir pour tout conflit de contrat avant d'écrire hors périmètre.
- Ressources propres : checkout T3, dépendances/sorties générées, socket temporaire et port éphémère du harness ; pas de service réel ni d'envoi externe. Budget inconnu, réévaluation après deux échecs sans preuve nouvelle.

## Adaptation du 14 décembre 2026

Comparer les offres Le Parking de la page courante, en mémoire, avec ou sans `AUTOFIND_MEMBER_LIBRARY`. N’écrire ni favori ni entrée de bibliothèque. Conserver la portée de session et la route de relecture. Le lecteur Le Parking expose un lien de détail validé facultatif et une date d’observation. Ne déduire aucun lien absent. La voie Leboncoin reste masquée et gelée. Vérifier la compatibilité avec les fixtures historiques sans changement de cette voie. Aucune activation ni interaction avec un site tiers.

## Acceptation et vérification

| Critère | Contrôle et preuve attendus |
| --- | --- |
| Sélection simple | Zéro/un choix explique minimum deux, maximum trois, retirer/remplacer/vider ; contrôle clavier et tactile explicite, indépendant des favoris ; durée locale annoncée |
| Continuité | Retour à la même recherche, filtres, tri, position et focus ; pas de page vide réinitialisée ; rendu sans JS reste une liste navigable avec contrôles indisponibles explicites |
| Comparaison utile | Prix/année/km/énergie, différences et inconnus, source et date de chaque offre ; capture/export distingués ; pas de certification de véhicule ou prix |
| Données courantes | Relecture obligatoire via route admise, IDs bornés, 409 retrait/503 panne all-or-none ; rotation avant/pendant/après relecture et onglet masqué ne laissent rien exposé |
| Régressions | Favoris et liens partagés existants conservent leurs comportements ; aucune sauvegarde/alerte créée par Comparer |
| Mobile, accessibilité et performance | Chromium/WebKit, 390×844 et 1280×900, plus 320 px/200 % et clavier ; axe, captures inspectées ; LCP <2,5 s, CLS ≤0,1 ; erreurs/chargement/offline/réessai lisibles |

## Plan, commandes et livraison

1. Réutiliser la comparaison et son lecteur, étendre le DTO de manière additive selon ADR-0040 ; tests de provenance et erreurs, aucun résumé depuis les cartes.
2. Ajouter sélection locale et retour contextuel. Exporter `checkDirectComparison(options)` depuis le nouveau module navigateur et fournir son contrat d'appel. Intégrer cet appel au runner partagé selon le mandat du pilote.
3. Capturer et inspecter les écrans, consigner les gates et limites, committer uniquement les fichiers attribués. Pas de sous-délégation, PR ou push depuis l'enfant.

Commandes sérialisées : `pnpm install --frozen-lockfile`, `pnpm --workspace-concurrency=1 --filter @auto-world/demo-search-contract... build`, `pnpm --filter @auto-world/web exec tsc -p tsconfig.test.json`, `node --test apps/web/test/catalogue*.test.mjs`, `pnpm --filter @auto-world/web lint`, `pnpm --filter @auto-world/web typecheck`, `pnpm --filter @auto-world/web test`, `NEXT_PUBLIC_PRIVATE_WEB=1 NEXT_TELEMETRY_DISABLED=1 pnpm --workspace-concurrency=1 --filter @auto-world/web... build`, harness catalogue ciblé puis régressions Favoris/liens. Puis `pnpm secrets:check` et `git diff --check`. Gates globaux au pilote après intégration.

Créer `docs/validation/TASK-0206.md` d'après le [modèle](../../docs/validation/TEMPLATE.md). Enregistrer SHA/tree, commandes réellement exécutées, captures et modèle/effort observés. Pas de nouvelle télémétrie de sélection ; statuts et durée agrégés existants seulement. DTO additif, aucune migration, rollback build précédent. Ni réussite locale ni commit ne valent acceptation source/main.
