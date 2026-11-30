# Développement du parcours acheteur — 30 novembre 2026

Le propriétaire approuve les propositions de roadmap et l'inspiration SalvageAlert, puis demande leur développement autonome. Cette demande autorise la réalisation, les corrections, tests et revues nécessaires ; elle remplace le statut « révision documentaire uniquement » des échanges antérieurs. Elle n'invente aucune donnée, identité véhicule, règle fiscale ou permission de source.

Responsable de l'intégration : Codex, branche `docs/buyer-roadmap-market-benchmark`, base fonctionnelle `6dcc3e15` et cadrage `1f3c3e27`. Le projet original sale reste intact. Un auteur par checkout ; lots indépendants dans des checkouts T3 isolés, intégration séquentielle. Ce registre conserve le travail restant ; un premier lot livré ne clôt pas l'ensemble du programme.

| Voie | Travail concret | État au démarrage / dépendance |
| --- | --- | --- |
| Référence stock | [0204](../../roadmap/tasks/TASK-0204-useful-inventory-baseline.md) : outil sur fixtures, dénominateurs et intentions reproductibles | Protocole/outil réalisés, neuf tests et revue locale ; gates intégrés attendus, référence de stock réel non mesurée |
| Décision et budget | [0205](../../roadmap/tasks/TASK-0205-decision-budget.md) : fiche, preuve datée, postes connus/estimés/inconnus | Réalisé et testé localement ; corrections des revues intégrées, gates finaux attendus ; contrat [0040](../decisions/ADR-0040-buyer-decision-first-slice.md) |
| Comparaison directe | [0206](../../roadmap/tasks/TASK-0206-direct-comparison.md) : sélection dans les résultats, relecture et retour contextuel | Intégré et corrigé après deux revues ; qualification commune et livraison attendues, pas de déduplication implicite |
| Historique | Exposer observations successives admises ; dates et remise en vente seulement sur preuve | [0207](../../roadmap/tasks/TASK-0207-offer-price-history.md) intégré et corrigé après deux revues ; qualification locale commune acquise, CI source/main et installation encore ouvertes |
| Sauvegarde durable | [0208](../../roadmap/tasks/TASK-0208-member-library.md) : reprendre favoris/recherches entre sessions du même compte | Intégré avec corrections de revue et qualification locale commune ; gates source/main et installation hébergée encore ouverts ; [ADR-0041](../decisions/ADR-0041-private-member-library.md) ; identité Django privée, CSRF/CAS et effacement, portée de session inchangée |
| Suivi choisi | Distinguer enregistrer et suivre ; événements idempotents, pause/désabonnement et boîte de réception | Après contrat durable ; canal externe séparé, jamais activé par un favori |
| Recherche et import | Critères éditables, géographie et devises ; calcul qualifié UE → France puis hors UE dont Corée | Données et droits par marché, règles officielles versionnées et corpus ; budget préparatoire 0205 ne les remplace pas |
| Recette et livraison | 0200/0199, contrôle photo 0202 et rapprochement 0203 | Restent ouverts selon leurs preuves existantes ; ne pas refaire les livraisons acquises ni déclarer un verdict humain à la place du propriétaire |

Les horizons natif, EV, identité/VIN, comparables et scores, flux directs et B2B restent ceux de [l'epic](../../roadmap/epics/EPIC-001-buyer-decision.md). Ils suivent leurs critères de passage ; aucun n'est annoncé comme déjà disponible. Prochaines décisions techniques prises par le responsable à mesure des preuves, sans confirmation routinière du propriétaire.

Chaque lot garde ses validations, revue indépendante, rollback et distinction entre tests locaux, CI source/main et version réellement installée. Les gates globaux restent ceux de [DEVELOPMENT_WORKFLOW](../DEVELOPMENT_WORKFLOW.md) ; l'autorisation de développer ne dispense d'aucune qualité visuelle ou fonctionnelle.
