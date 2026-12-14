# ROADMAP MASTER — AutoFindex

## Collecte mondiale Le Parking — 7 décembre 2026

[TASK-0222](roadmap/tasks/TASK-0222-leparking-continuous-collection.md) prépare la collecte continue au palier de deux millions d’annonces actives, France puis Europe. Validation hors production et revue avant activation par le pilote.

## Révision du 2 décembre 2026 — reprise par l'équipe T3

Le propriétaire confie la suite à l'équipe T3 décrite dans [TEAM.md](TEAM.md) : pilotage et développement Claude Opus 5.5, revue GPT-6.2 Astra, rédaction Gemini 4 Neon. L'[audit du 2 décembre](docs/audit/AUDIT-2026-12-02.md) fonde cette révision. La direction produit du 30 novembre ci-dessous reste valable ; cette section change l'ordre et la façon de livrer.

**Voie Leboncoin : hors du périmètre de l'équipe T3.** Le 2 décembre, le propriétaire a décidé de laisser en l'état, sous sa responsabilité, le scraper, le catalogue membre Leboncoin et leurs services. L'équipe n'y touche pas et ne les développe pas. [ADR-0043](docs/decisions/ADR-0043-leboncoin-stop-condition.md) consigne les constats de l'audit et cette décision. Tout le reste de la roadmap est indépendant de cette voie.

**Thèse produit.** Un comparateur d'annonces de plus n'a pas d'avantage durable, surtout sans inventaire. AutoFindex devient le **copilote de la décision d'achat** : il apporte sa valeur sur toute annonce, y compris celle que l'acheteur a trouvée ailleurs. Il dit ce qui est déclaré, inconnu et incohérent, calcule le coût réel d'acquisition à partir des règles officielles datées et suit la décision jusqu'à l'achat. L'inventaire sous contrat vient enrichir ce copilote au lieu de le conditionner.

### Jalons révisés

| Jalon | Résultat acheteur | Contenu | État au 2 décembre |
| --- | --- | --- | --- |
| M0 — Reprendre la main | Une base de travail claire pour l'équipe | Fusion de cette révision ; nom de produit unique **AutoFindex** (décision du propriétaire du 2 décembre), appliqué à l’interface et à la documentation vivante le 14 décembre ([TASK-0226](roadmap/tasks/TASK-0226-autofindex-name.md)) ; restent les descriptions systemd et l’en-tête du collecteur | En cours |
| M1 — Analyser n'importe quelle annonce | Coller une annonce, obtenir une fiche déclaré / inconnu / à vérifier / à demander, l'ajouter à la comparaison | [TASK-0209](roadmap/tasks/TASK-0209-listing-copilot.md), analyseur déterministe FR/DE et corpus annoté | READY |
| M2 — Connaître le vrai coût | Coût d'immatriculation en France calculé, puis coût rendu Allemagne → France poste par poste | [TASK-0210](roadmap/tasks/TASK-0210-registration-cost-engine.md) : moteur de règles versionnées (sources officielles, dates d'effet, cas de référence) qui donne à la readiness de [TASK-0010](roadmap/tasks/TASK-0010-fiscal-rule-versioning-readiness.md) un consommateur réel. Puis corridor Allemagne → France | Étape A (sourçage, ADR-0044, revue) READY ; étape B (moteur et interface) NOT_READY jusqu'à l'acceptation de A |
| M3 — Revenir et être prévenu | Dossier de décision (annonces analysées, comparaison, budget) retrouvé entre appareils, puis alertes choisies | Bibliothèque du membre indépendante de la source, événements idempotents et un canal de notification. Les PR 361 à 363 sont rattachées au catalogue Leboncoin et mises de côté avec lui ; la logique éprouvée de la PR 362 (autorité Django, isolation, effacement) est réutilisée | Après M1 |
| M4 — Inventaire sous contrat | Offres réelles par la porte d'entrée | Flux de concessionnaires et partenaires sous contrat ; registre canonique, provenance et retraits ; mesure 0204 sur le stock réel | Démarches commerciales du propriétaire |
| M5 — Application et international | iOS/Android, corridors hors UE dont Corée, recherche en langage naturel | Expo sur le design system partagé ; corridors qualifiés un par un ; IA outillée qui appelle les moteurs déterministes | Horizon |

M1 et l'étape de sourçage de M2 ne dépendent d'aucune source réelle et avancent en parallèle dans deux worktrees. M3 réutilise M1. M4 dépend de contrats que seul le propriétaire peut signer. Le 3 décembre, le propriétaire a clos TASK-0005 (DONE sur son périmètre fonctionnel) et abandonné l'admission d'images de TASK-0005A au profit d'une hygiène proportionnée ([ADR-0047](docs/decisions/ADR-0047-close-image-admission.md)). La protection des données réelles déjà en service suit [TASK-0217](roadmap/tasks/TASK-0217-real-data-runtime-protection.md).

### Ce qui rend le produit innovant

1. **Analyse universelle d'annonce** (M1) : utile sur n'importe quel site et n'importe quel pays, sans collecte.
2. **Coût réel explicable** (M2) : chaque euro relié à sa règle, sa source officielle et sa date d'effet ; un poste inconnu reste visible comme inconnu.
3. **Dossier de décision** : annonces analysées, comparaison, budget, questions vendeur et preuves datées réunis dans un seul document partageable.
4. **Agent d'achat outillé** (M5) : l'IA comprend la demande et explique ; les moteurs déterministes calculent et font foi.

### Voie légère de livraison

Le cérémonial complet (checkpoints source/main, PR de consignation, validation détaillée) reste obligatoire pour les frontières sensibles : données réelles, identité et comptes, paiement, fiscalité, IA, infrastructure. Un changement UI ou documentaire à faible risque suit la [voie légère](docs/DEVELOPMENT_WORKFLOW.md#voie-légère) : une PR avec ses tests, la CI verte, une revue Astra et une note de validation d'une page. Aucune PR distincte ne sert à « consigner » la livraison d'une autre.

## Direction produit — révision du 30 novembre 2026

**Trouver le meilleur achat automobile parmi plusieurs marchés, comprendre son coût d'acquisition et suivre sa décision jusqu'au contact vendeur.** Le propriétaire confirme les trois ambitions ensemble : meilleur achat, import au coût total et couverture mondiale. La France est la première destination à qualifier ; l'Europe, la Corée et les autres marchés restent dans la trajectoire.

Le parcours commun est : **chercher → sélectionner → comparer les offres et les coûts → vérifier la source → retrouver et surveiller**. Le produit expose ce qui est connu, estimé et encore manquant. Sa simplicité mobile doit permettre de profiter de cette profondeur sans multiplier les écrans.

Cette direction s'appuie sur le [benchmark de six références](docs/product/MARKET_BENCHMARK_2026-11-30.md) : agrégation et continuité de recherche, transparence du prix, sélection/comparaison, alertes choisies et preuves datées. Les choix en découlant sont nos hypothèses produit, pas des performances démontrées. L'[EPIC-001](roadmap/epics/EPIC-001-buyer-decision.md) définit leurs dépendances et critères mesurables.

Référence de présentation ajoutée à la demande du propriétaire : [SalvageAlert](docs/product/SALVAGEALERT-2026-11-30.md). Ses supports publics inspirent une fiche de décision, la décomposition du coût et le suivi du véhicule. Propositions J1/J2/J3 à cadrer dans [DESIGN](DESIGN.md#proposed-decision-flow--salvagealert-reference) ; le site a refusé la consultation directe, donc sa fluidité et ses parcours mobiles ne sont pas validés. Cette piste ne change pas la recette J0 ni les autorisations de données.

Les [anciens checkpoints et la roadmap précédente](roadmap/history/ROADMAP-2026-11-30.md) sont conservés comme historique. L'état opérationnel actuel est dans [CURRENT](roadmap/CURRENT.md) ; les preuves de livraison restent dans les fiches et [DELIVERY](roadmap/DELIVERY.md). Cette révision ne marque aucune nouvelle fonctionnalité Done.

## Développement autorisé — 30 novembre 2026

Le propriétaire demande maintenant la réalisation autonome des propositions. Le [registre de développement](docs/product/BUYER_IMPLEMENTATION_2026-11-30.md) conserve les lots et leurs dépendances. Les premières tranches isolées prêtes sont [0205, fiche et budget](roadmap/tasks/TASK-0205-decision-budget.md) et [0206, comparaison directe](roadmap/tasks/TASK-0206-direct-comparison.md), sur les publications déjà admises. Le diagnostic 0204, l’historique, la persistance et le suivi restent dans le programme. Aucun nouveau résultat, calcul fiscal, marché ou déploiement n’est encore validé par ces briefs.

## État de départ et travail actif

| Périmètre | Acquis documenté | Ce qui reste à prouver ou développer |
| --- | --- | --- |
| Catalogue membre privé | Source `6dcc3e15` publiée le 30 novembre à 19:51 UTC ; recherche, fiche, photos et favori de session vérifiés dans le reçu | Contrôle hébergé ciblé du filtre « Avec photos » ; rapprochement des preuves finales de 0203. Voir [état et limites des preuves](docs/validation/ROADMAP-2026-11-30.md). |
| Prototype synthétique | Recherche persistante, fiches, comparaison, listes locales, historique ; lanceur 0201 accepté et corpus de 1 000 annonces fictives | 0200 : deuxième destination de livraison et backend dédiés à `/recette` ; 0199 : verdict d'utilisabilité sur appareil. |
| Import | Dossier Allemagne → France et impression déjà livrés sur prototype, orientation vers services officiels | Postes de coût liés à une sélection, puis calculs qualifiés par corridor. Le guide existant n'est pas un moteur fiscal. |
| Recherche / suivi | Recherche membre par mots ; favoris/recherches de session ; seuil synthétique relu à l'écran | Compréhension de contraintes, sauvegarde entre appareils et notifications durables restent des lots distincts. |
| Intelligence / expansion | Contrats de provenance, taxonomie, observations et projet mondial | Rapprochement qualifié, comparables, scoring, flux supplémentaires et applications natives suivent leurs propres preuves. |

Références : [recette V1](docs/RECETTE_PROTOTYPE_V1.md), [import 0158](roadmap/tasks/TASK-0158-impression-dossier-import.md), [session ADR-0038](docs/decisions/ADR-0038-private-catalogue-favorites.md), [recherche 0171](roadmap/tasks/TASK-0171-member-natural-search.md), [veille 0174](roadmap/tasks/TASK-0174-demo-price-watch.md).

**Séquence active :** terminer [TASK-0200](roadmap/tasks/TASK-0200-recette-privee.md), effectuer [TASK-0199](roadmap/tasks/TASK-0199-recette-prototype.md) ; la qualification différée 0005/0005A est close par ADR-0047. Le contrôle résiduel [0202](roadmap/tasks/TASK-0202-filtre-photos.md) et le suivi [0203](roadmap/tasks/TASK-0203-archive-catalogue.md) sont des clôtures ciblées, pas des fonctionnalités à reconstruire. Le nouveau diagnostic [TASK-0204](roadmap/tasks/TASK-0204-useful-inventory-baseline.md) est réalisé sur fixtures et en cours de qualification ; sa référence réelle reste non mesurée.

## Jalons acheteur

| Jalon | Sortie attendue | Décision de passage |
| --- | --- | --- |
| J0 — Essayer | Parcours de recette existant sur téléphone : recherche, fiche, comparaison et listes | Recette 0200/0199 et confirmation positive d’utilisabilité ; un refus maintient J0 ouvert jusqu’à correction et nouvel essai. La preuve du dossier import 0158 reste séparée |
| J1 — Trouver | Stock exploitable et recherches pertinentes par marché/segment | Référence de couverture des champs, fraîcheur et retraits ; qualité des résultats mesurée sur intentions définies |
| J2 — Choisir | Deux ou trois véhicules comparés, offres sources, données inconnues et dossier de coût lisibles | Rapprochements testés, comparaison mobile, provenance et bases de coûts compatibles |
| J3 — Revenir | Sélection entre appareils, changements utiles et alertes choisies | Identité/isolation, persistance, événements sans doublons, consentement et livraison vérifiés |
| J4 — Étendre | Coût rendu qualifié et couverture internationale croissante | Calcul et données validés par corridor ; droits, fraîcheur, qualité et coûts par marché |

Les [critères détaillés](roadmap/epics/EPIC-001-buyer-decision.md) font autorité pour le cadrage. J2 et J3 peuvent avancer indépendamment après leurs propres dépendances ; J4 n'attend pas toutes les notifications si ses calculs et données sont qualifiés. Le dossier d'import commence tôt, ses montants complets viennent progressivement. Une évaluation de prix, une estimation fiscale et un historique véhicule restent trois preuves différentes.

## Priorités qui changent

- Mesurer la **couverture utile** avant d'afficher des objectifs de millions d'annonces : champs exploitables, marchés éligibles, fraîcheur, offres et véhicules distincts quand le rapprochement est validé.
- Donner une place centrale à la **sélection et à la comparaison** dès P1, en réutilisant les parcours existants.
- Préparer le **coût d'acquisition dès V1** : prix vendeur, devise, frais connus, estimations et inconnus. Qualifier les calculs UE puis hors UE ; ne jamais présenter un sous-total comme un coût rendu complet.
- Préparer tôt les observations de prix et retraits, puis **sauvegarde durable et alertes**. Une sélection ne déclenche pas automatiquement un abonnement.
- Livrer la **recherche naturelle** sur un contrat déterministe et un corpus évalué. Le travail de compréhension peut être préparé en parallèle ; une formulation plus souple ne compense pas une donnée absente.
- Conserver mobile natif, EV, scoring, partenaires directs et B2B dans l'ambition mondiale, avec des déclencheurs de livraison vérifiables plutôt qu'une accumulation de fonctionnalités dans un seul MVP.

## North Star

Mesurer les recherches qui permettent de constituer une sélection pertinente, compréhensible et encore disponible, puis les retours utiles à cette sélection. Définir les intentions, dénominateurs et instruments avant collecte. La réussite commerciale, la précision des estimations et la couverture mondiale ne sont pas encore démontrées. L'[epic](roadmap/epics/EPIC-001-buyer-decision.md#mesures-et-vérification) distingue objectifs proposés, références à mesurer et conditions obligatoires.

## Strategic Moats — actifs à construire dès le début
1. Vehicle Graph : l'entité véhicule est distincte des annonces et conserve ses observations successives.
2. Vehicle Knowledge Graph : taxonomie versionnée marques/modèles/générations/versions/moteurs/options/codes constructeurs.
3. Historical Market Graph : first_seen/last_seen, prix, kilométrages, vendeurs, pays, réapparitions et changements de source.
4. Provenance Graph : chaque donnée critique possède source, observed_at, méthode et niveau de confiance.
5. Golden Datasets : corpus vérifiés pour normalisation, déduplication, pricing, VIN, specs et IA.
6. Direct Supply Network : API/feeds directs concessionnaires et partenaires afin de réduire progressivement la dépendance aux marketplaces.
7. Market Intelligence : comparables, liquidité, décote, temps de vente, indices pays/modèles et produits B2B.

## Principes non négociables
- Mobile-first, API-first, event-driven lorsque pertinent.
- UI/UX premium first-class ; jamais repoussée au polish final.
- Design system partagé web/mobile avant prolifération des écrans.
- Simplicité apparente + puissance progressive.
- Navigation courte, cohérente et prévisible.
- États loading/skeleton/empty/error/offline/success conçus explicitement.
- Validation visuelle/UX, accessibilité et performance perçue obligatoires avant Done.
- VehicleEntity != Listing : ne jamais modéliser le produit comme une simple table d'annonces.
- Provenance obligatoire pour chaque champ critique.
- Valeurs contradictoires conservées comme observations ; aucune écrasée silencieusement.
- Raw payloads immuables + données canoniques versionnées et rejouables.
- Connecteurs isolés ; une panne source ne casse pas la plateforme.
- Déduplication probabiliste mais explicable.
- IA hors du chemin critique lorsqu'une règle déterministe suffit.
- LLM interdit comme source d'une donnée fiscale, VIN, technique, pollution, prix ou historique non vérifiée.
- Recherche cible <500 ms p95 hors génération IA.
- Aucune source sans statut d'usage documenté.
- Feature flags pour fonctionnalités risquées.
- Internationalisation structurelle dès le schéma : langues, monnaies, km/miles, kW/ch, conduite, fiscalité, normes.

## Vehicle Intelligence Layer
Chaque annonce doit progressivement résoudre vers :
Listing -> VehicleEntity -> Identity/VIN -> Specs -> Emissions -> History -> Provenance -> Trust -> Market Value -> Deal Score -> Registration/Import -> Total Cost.

### VIN & Identity Resolver
- VIN lorsqu'il est légalement/contractuellement disponible ; sinon résolution marque/modèle/génération/version/moteur/année.
- décodage VIN via sources autorisées et données constructeurs/partenaires ;
- contrôle de cohérence VIN vs annonce ;
- conservation du niveau de confiance ;
- jamais inventer un VIN ou une caractéristique absente.

### Vehicle History Gateway
Architecture multi-fournisseurs : Histovec lorsque le parcours et l'éligibilité le permettent, CarVertical ou autres partenaires commerciaux si intégration/affiliation autorisée, bases partenaires/constructeurs et notre propre historique d'observation. Si aucune API/licence ne permet d'afficher les données, l'UI route explicitement l'utilisateur vers le fournisseur au lieu de prétendre posséder le rapport.

### Specs & Emissions Resolver
Résoudre avec provenance : puissance kW/ch, cylindrée, énergie, transmission, masse, norme Euro, CO2 WLTP/NEDC selon contexte, consommation, autonomie électrique, puissance fiscale lorsque connue/calculable, caractéristiques utiles à l'immatriculation/import. Priorité aux sources officielles/licenciées et au VIN ; fallback modèle/version avec confiance affichée.

### French Registration Engine
Moteur versionné par date et règles officielles permettant d'estimer le coût d'immatriculation français avec le minimum de saisie utilisateur. Les paramètres régionaux, énergie, puissance fiscale, âge/date de première immatriculation, émissions, exonérations/réductions et taxes applicables sont des règles versionnées avec source et effective_from/effective_to. Le calcul doit distinguer véhicule déjà immatriculé en France, import UE/EEE et import hors UE. Les estimations doivent exposer hypothèses et incertitude.

### Landed Cost / Total Acquisition Cost
Pour les imports : prix converti, transport/logistique, assurance transport si applicable, droits/taxes applicables selon origine et preuve d'origine, TVA lorsque applicable, homologation/RTI/COC selon cas, fiscalité environnementale applicable, immatriculation et autres frais documentés. Chaque poste est séparé, versionné et explicable. Ne jamais afficher un faux total précis lorsqu'une donnée obligatoire manque.

### Trust Score
Score distinct du Deal Score : incohérences VIN/specs/km/prix, photos réutilisées, anomalies historiques, contradictions entre sources, vendeur/source, données manquantes. Le score doit être explicable et ne jamais présenter une suspicion algorithmique comme un fait établi.

### Deal Score & Pricing
Valeur marché + intervalle de confiance + comparables + impact km/âge/options/pays + liquidité + historique de prix. Aucun score si la confiance minimale n'est pas atteinte.

### Computer Vision
Détection assistée depuis photos : couleur, carrosserie, jantes, certains équipements visibles, doublons via perceptual hash et anomalies évidentes. Les inférences CV sont marquées comme telles et ne remplacent pas une donnée certifiée.

## AI Buying Agent
L'IA devient un agent d'aide à l'achat outillé : comprendre une recherche naturelle, appeler Search/Compare/History/Pricing/Registration/Import/SaveSearch, expliquer les résultats et surveiller une recherche. Les outils déterministes et bases restent autoritaires. Toute affirmation importante doit être traçable vers les données.

## Expérience produit cible
- Search : langage naturel + filtres progressifs.
- Explore : filtres experts, carte et zones géographiques/rayons.
- Deals : opportunités fondées sur Pricing + confiance.
- Vehicle Detail : photos d'abord, informations décisionnelles ensuite.
- Verify : historique externe/interne, VIN, provenance et Trust Score.
- France Cost : carte grise et coût rendu/immatriculé.
- Compare : deux ou trois véhicules dans le premier parcours, différences utiles et offres alternatives ; élargissement et explication IA après validation du besoin.
- Watch : alertes nouvelles annonces, baisse de prix, deal détecté.
- Garage : favoris, comparaisons, recherches sauvegardées.
- Share : liens propres vers véhicule/comparaison/recherche pour acquisition organique.

## Platform capabilities supplémentaires
- Search géographique mondiale : rayon, pays inclus/exclus, distance vendeur et transport estimé.
- Source Registry opérationnel avec health score, volume, droits, fraîcheur, couverture, erreurs et coût.
- Internal Ops Console pour inspecter ingestion, mapping, dedup, provenance, anomalies, pricing et incidents.
- Feedback loop utilisateur : signaler mauvaise version, doublon, option ou information ; corrections auditables vers golden datasets.
- Event model : listing.created/updated/removed, price.changed, mileage.changed, vehicle.matched, history.updated, deal.detected, trust.changed.
- Market indices : prix, décote, liquidité, jours en stock, pays les moins chers, évolution temporelle.

## Stack de référence
Web: Next.js + TypeScript. Mobile: React Native/Expo. Backend: TypeScript/Fastify ou NestJS; Python pour ML/data si utile. PostgreSQL, OpenSearch, Redis, S3-compatible, queues/events, Terraform, GitHub Actions, OpenTelemetry.

## Direction UI/UX
Le produit doit paraître simple même lorsqu'il orchestre des millions d'annonces et des dizaines de filtres. Grandes surfaces respirantes, hiérarchie typographique nette, animations utiles et courtes, cartes lisibles en <2 secondes, photos mises en valeur, conventions natives iOS/Android, dark mode, aucune UI d'administration brute exposée au client. Contrat : `docs/PRODUCT_UX.md`.

## Macro-phases

Les phases restent des horizons de capacité. Les jalons acheteur et leurs dépendances pilotent les lots ; aucun quota de sources ou d'annonces ne remplace la preuve d'utilité.

### P0 — Fondation
Contrats, provenance, sécurité, identité et règles versionnées. La qualification différée des images est close par [ADR-0047](docs/decisions/ADR-0047-close-image-admission.md), qui la remplace par une hygiène proportionnée ; la protection des données réelles suit TASK-0217.

### P1 — Vertical Slice
J0 puis J1/J2 : parcours complet sur fixtures, recette mobile et dossier import ; stock utile, fraîcheur et observations. Passer aux flux réels seulement après qualification des droits et de l'infrastructure pour l'exposition concernée. La comparaison et la préparation d'import appartiennent déjà à ce parcours.

### P2 — MVP France/Allemagne/Corée
J2/J3 et premiers corridors J4 : offres rapprochées, sélection durable, alertes choisies, coût rendu qualifié par corridor et recherche naturelle évaluée. France destination initiale, Allemagne et Corée dans la trajectoire ; aucun pays ni nombre de sources présumé prêt. Les applications natives suivent la validation du besoin mobile et de la synchronisation.

### P3 — Product Market Fit
Mesurer les décisions et retours utiles ; enrichir comparables, repère de prix, Trust/Deal Score explicables, données EV, recommandations et offre premium après validation de leurs données et de leur usage.

### P4 — Europe + Asie
Étendre marchés et flux concessionnaires directs, destination par destination ; enrichir Vehicle Graph, partenaires d'historique/specs et premiers usages B2B selon droits, qualité et coûts observés.

### P5 — Global Platform
Couverture mondiale, autres destinations, API B2B et indices de marché lorsque pertinence, fraîcheur et économie de fonctionnement sont démontrées. Les anciens objectifs de volume restent historiques, sans valeur de critère d'acceptation.

## Workstreams
A Product/UX & Design System; B Data Acquisition/Connectors; C Vehicle Knowledge Graph & Canonical Data; D Search/Geo; E Dedup/Vehicle Graph; F AI/NLP/CV; G Pricing/Deal Score/Market Intelligence; H VIN/History/Trust; I Specs/Emissions; J French Registration & Import/Landed Cost; K Accounts/Alerts/Share; L Dealer/B2B; M Platform/DevOps/SRE/Ops Console; N Security/Privacy/Legal; O Analytics/Growth/Feedback/Evals.

## Dépendances structurantes
- AI Search dépend de taxonomy + Search API déterministe.
- Vehicle History dépend de contrats fournisseurs + identity resolver.
- Registration dépend de specs/emissions + règles officielles versionnées + localisation utilisateur.
- Import Cost dépend de provenance/origine + règles versionnées ; ne jamais confondre pays de vente et origine douanière.
- Trust dépend de provenance + identity + historique ; Deal Score reste séparé.
- Deal Score dépend de history + comparables + quality gates.
- Alerts dépend d'événements idempotents + requêtes canoniques sauvegardées.
- Computer Vision ne devient source autoritaire que pour des champs explicitement permis et avec confiance.
- Global rollout dépend du Source Registry + i18n + unités + monnaies + taxes.

## Quality Gates spécifiques
- Golden dataset de référence avant dédup probabiliste/IA/pricing en production.
- Toute règle fiscale : source officielle, date d'effet, tests de cas limites, version et audit trail.
- Toute donnée VIN/history/specs : licence/statut d'usage + provenance + confidence.
- Toute estimation import : détail par poste + hypothèses + date des règles.
- Toute feature utilisateur : revue UX/visuelle + accessibility + performance.
- Toute suspicion Trust : formulation non diffamatoire, explicable et contestable/corrigeable.

## Stop conditions
Stopper une intégration si droits incertains, usage interdit, instabilité chronique, coût injustifié ou qualité dangereuse. Ne jamais livrer : filtres LLM non validés, scraper monolithique, UI couplée aux sources, règle fiscale non versionnée, donnée VIN/spec/pollution inventée, rapport historique présenté comme vérifié sans source, ranking sponsorisé invisible, Deal/Trust Score non explicable ou UI brute considérée temporaire.

## Exécution

Lire AGENTS, cette roadmap, [CURRENT](roadmap/CURRENT.md), le [workflow](docs/DEVELOPMENT_WORKFLOW.md), puis l'epic et le ticket sélectionnés. Une tâche admissible par voie indépendante, dépendances acceptées, un auteur par checkout et revue distincte. Un jalon PLANNED ou un ticket DRAFT ne devient pas READY par sa présence ici. Les contrats et preuves de source/main restent requis.

[ADR-0028](docs/decisions/ADR-0028-v1-prototype-functional-gate.md) conserve le périmètre synthétique du prototype ; la qualification différée des images est close par [ADR-0047](docs/decisions/ADR-0047-close-image-admission.md) ; les expositions privées spécifiquement autorisées suivent leurs propres contrats. Le benchmark et cette révision n'étendent aucune autorisation de collecte, de données, de publication ou de service payant. Les fondations du Vehicle Graph continuent d'orienter les contrats même avant leurs fonctionnalités avancées.
