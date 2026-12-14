# TASK-0205 — Fiche de décision et budget préparatoire

## Brief / Definition of Ready

- Statut : **intégré sur main (PR 358) au 14 décembre 2026 ; acceptation du propriétaire non consignée.** Statut initial : READY pour réalisation et validation isolées, P1, EPIC-001/J2. Le propriétaire autorise le développement autonome le 30 novembre 2026. Livraison/acceptation non acquises.
- Parcours : résultats → fiche → comprendre prix et preuve datée → saisir des estimations facultatives → identifier les postes encore inconnus → ouvrir la source ou le dossier import éligible.
- Dépendances disponibles : lecteur et fiche de `6dcc3e15`, design system existant, [ADR-0040](../../docs/decisions/ADR-0040-buyer-decision-first-slice.md), [PRODUCT_UX](../../docs/PRODUCT_UX.md), [DESIGN](../../DESIGN.md), [DoD](../../docs/DEFINITION_OF_DONE.md). Diagnostic du DTO effectué : aucun pays/frais/historique exposé. 0204 reste nécessaire aux décisions de couverture, pas à l'affichage honnête de ces inconnus. Aucun regroupement de véhicules dans ce lot.
- Responsable : coordinateur Codex ; exécutant isolé T3, modèle/effort hérités à relever à l'ouverture. Coordination gpt-6-astra/ultra ; revue distincte en lecture seule après proposition complète. Risque : représentation monétaire et frontière de session, justifiant revue approfondie.
- Base : branche documentaire `docs/buyer-roadmap-market-benchmark`, dernier commit contenant ce brief. Un writer, checkout T3 isolé ; aucune modification du projet original sale.
- Fichiers attribués : `apps/web/src/app/catalogue/[id]/publication.tsx`, nouveaux modules budget dans `apps/web/src/catalogue/` et `apps/web/src/app/catalogue/[id]/`, tests unitaires dédiés, `apps/web/test/catalogue-decision-browser.mjs`, fiche et validation 0205. Pas de modification de `page.tsx` résultats, des DTO/route/composants comparaison, du runner `private-catalog-browser.mjs`, des fixtures partagées ni des docs d'autres tâches : intégration par le coordinateur.
- Ressources : dépendances propres au checkout, sorties générées propres, lecteur Unix temporaire et port loopback éphémère du harness. Aucun service réel, source nouvelle, donnée privée, envoi ou déploiement. Budget de coût inconnu ; changer d'hypothèse après deux échecs identiques sans information nouvelle.

## Acceptation et vérification

| Critère | Contrôle et preuve attendus |
| --- | --- |
| Décision lisible | Prix, année/km, source et nature/date d'observation clairement hiérarchisés ; source accessible ; photos/favoris/navigation existants conservés |
| Budget honnête | Tous les postes ADR-0040, estimations facultatives séparées des montants publiés, inconnus explicites ; jamais un faux total, pays ou avantage fiscal |
| Exactitude | Prix null et zéro, centimes exacts, borne, saisies françaises valides, virgule/point selon contrat, vide/négatif/exponentiel/NaN/overflow rejetés ; édition invalide retire immédiatement l'ancien résultat |
| Isolation | Pas de stockage durable ou trafic de budget ; changement d'offre/prix/session et masquage d'onglet ne divulguent pas l'ancien budget |
| UI complète | Lecture serveur utile sans JS ; état de préparation avant hydratation sans saut, erreurs associées aux champs, offline sans perte silencieuse ; clavier, reduced-motion, zoom 200 %, 320 px ; captures et axe sur mobile/bureau Chromium/WebKit |
| Régressions | Galerie, source, favoris et retours inchangés ; performances LCP <2,5 s et CLS ≤0,1 mesurées selon harness, aucune nouvelle requête critique |

## Plan, commandes et livraison

1. Inspecter les contrats et réaliser la fiche + domaine monétaire pur ; tests ciblés avant le parcours navigateur.
2. Exporter `checkDecisionBudget(options)` depuis le module navigateur dédié ; documenter ses paramètres/états. Le coordinateur branche le module dans le harness commun. Pour l'essai local, une modification temporaire non livrée du runner est possible, à restaurer après vérification ; ne pas la committer.
3. Inspecter les captures réelles, consigner tous les résultats/échecs, livrer le commit et les artefacts au coordinateur pour intégration et revue distincte.

Installation : `pnpm install --frozen-lockfile`. Sérialiser les commandes : `pnpm --workspace-concurrency=1 --filter @auto-world/demo-search-contract... build`, `pnpm --filter @auto-world/web exec tsc -p tsconfig.test.json`, tests Node du budget ; `pnpm --filter @auto-world/web lint`, `pnpm --filter @auto-world/web typecheck`, `pnpm --filter @auto-world/web test`, `NEXT_PUBLIC_PRIVATE_WEB=1 NEXT_TELEMETRY_DISABLED=1 pnpm --workspace-concurrency=1 --filter @auto-world/web... build`, puis harness catalogue avec le parcours dédié intégré temporairement. Ne jamais lancer deux commandes qualité simultanées dans un checkout. Secrets et gates finaux du dépôt restent ceux de DEVELOPMENT_WORKFLOW, exécutés par le coordinateur après intégration.

Validation à créer d'après [le modèle](../../docs/validation/TEMPLATE.md) dans `docs/validation/TASK-0205.md`. Aucun événement de sélection collecté : ADR-0038 demeure applicable ; preuves de performance locales seulement. Pas de migration. Rollback par build précédent sans données à supprimer. Ne pas créer de PR ni pousser depuis l'enfant ; fournir SHA, fichiers, commandes, captures et limites. Pas de Done avant revue et gates applicables. Aucune sous-délégation nécessaire.

## Exécution isolée ouverte le 30 novembre 2026

- Base vérifiée : `542b5b6519640f20c1216ed8ead9d6afc5f75728`, branche `t3/buyer-decision-budget`, checkout initial propre.
- Exécutant : Codex via T3, `gpt-6-astra`, effort `ultra` (runtime hérité observé). Pas de sous-délégation. Inspection et début d'installation avant 21:19:54 UTC ; début exact `unknown`.
- Plan local : conserver galerie/actions ; placer prix/année/km/preuve/source avant caractéristiques secondaires ; six estimations sous disclosure natif, prix publié séparé ; domaine BigInt et format local exact ; reset au masquage/navigation/changement d'offre/prix/session ; module navigateur intégré temporairement sans livrer le runner.
- Design appliqué : DESIGN « Proposed decision flow », « Visual language », PRODUCT_UX « Simple first ». Skills uncodixfy et vercel-react-best-practices lus ; contrat design existant suffisant, aucune modification partagée.

## Proposition réalisée — 30 novembre 2026, 21:27 UTC

Fiche hiérarchisée, budget préparatoire à six estimations sous disclosure, sous-totaux distincts BigInt et format exact local, inconnus explicites et reset mémoire offre/prix/session/masquage. Galerie/favoris/source/navigation conservés. [Validation et intégration exacte du callable](../../docs/validation/TASK-0205.md).

Build privé, lint, typecheck et 247 tests web PASS. Nouveau parcours Chromium/WebKit × mobile/bureau, 20 inspections axe/overflow/captures et 320 px/200 %, réactivité ≤100 ms PASS. Navigation existante Chromium et guide HistoVec deux moteurs PASS. Runner temporaire restauré ; patch d'intégration séparé dans la validation. Le coordinateur doit intégrer/appeler le mode dédié et traiter l'harmonisation éventuelle du format partagé hors de ce lot. **En attente d'intégration, revue indépendante et gates globaux ; aucune acceptation/production revendiquée.**

Intégration coordinateur : `c95fe9cd`, puis corrections des revues fenêtre visible, état sans caractéristiques et premier `pageshow`, format partagé exact et scénario dans la matrice par défaut. [Preuves détaillées](../../docs/validation/TASK-0205.md#intégration-et-corrections-indépendantes--30-novembre-2026). Réalisation locale qualifiée ; gates intégrés/source/main attendus, pas Done.
