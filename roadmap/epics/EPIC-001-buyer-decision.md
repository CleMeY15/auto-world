# EPIC-001 — Trouver, comparer et suivre un achat automobile international

Statut : **PLANNED — cadrage produit**, 30 novembre 2026. Propriétaire : coordination produit Codex ; réalisation par lots avec responsable et revue distincts. Les trois axes sont demandés par le propriétaire : meilleur achat, coût total d'import et couverture mondiale. Les critères chiffrés ci-dessous sont des objectifs proposés, pas des résultats ni des normes de marché.

Contrats : [roadmap](../../ROADMAP.md), [benchmark](../../docs/product/MARKET_BENCHMARK_2026-11-30.md), [UX](../../docs/PRODUCT_UX.md), [DoD](../../docs/DEFINITION_OF_DONE.md), [fondations](EPIC-000-foundation.md). L'epic n'autorise ni exécution automatique de ses lots ni activation de sources. Chaque futur ticket doit satisfaire le [brief](../templates/TASK.md) ; tout contrat partagé ambigu requiert un ADR avant implémentation.

## Parcours et portée

L'acheteur définit son budget, ses critères et les pays de recherche, retient deux ou trois véhicules, compare leurs offres et leur coût d'acquisition pour sa destination, ouvre la source pour vérifier ou contacter le vendeur, puis retrouve sa sélection et ses changements. Commencer par une destination France ; conserver l'expansion mondiale, dont la Corée. Ne présenter comme disponibles que les marchés effectivement qualifiés.

Les parcours multi-pays et import commencent sur fixtures identifiées comme fictives. Les preuves synthétiques, l'exposition privée existante et une future exploitation de nouveaux flux sont trois périmètres distincts.

## Jalons et critères de passage

| Jalon | Résultat acheteur | Dépendances et preuve attendue |
| --- | --- | --- |
| J0 — Essayer la V1 existante | Parcours de recette existant sur téléphone : recherche, fiche, comparaison et reprise des listes | Terminer [0200](../tasks/TASK-0200-recette-privee.md), puis recette et confirmation positive d’utilisabilité [0199](../tasks/TASK-0199-recette-prototype.md). Un verdict négatif maintient J0 ouvert : qualifier les réserves, corriger et refaire les parcours concernés. Le dossier import conserve sa preuve 0158 séparée et évolue en J2 ; le périmètre de 0200/0199 n’est pas étendu. Réutiliser [0201](../tasks/TASK-0201-api-profil-web.md). Reprendre la qualification différée 0005/0005A selon [ADR-0028](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md), sans PASS implicite. |
| J1 — Trouver des offres exploitables | Rechercher par budget, modèle, année, km et zone, comprendre ce qui est disponible dans chaque marché | Diagnostic [0204](../tasks/TASK-0204-useful-inventory-baseline.md), droits par source, champs canoniques et cycle de fraîcheur/retrait. Référentiel de dix intentions convenues : objectif proposé d'au moins deux véhicules pertinents distincts pour huit intentions, mesuré séparément sur fixtures et sur stock autorisé. Définir segment et dénominateur avant mesure. Vérifier la distinction des véhicules sur fixtures annotées ou sur un échantillon autorisé annoté manuellement ; garder un état « indéterminé ». Le comptage agrégé des véhicules uniques reste non mesuré avant qualification du rapprochement J2. Les cas non couverts restent visibles. |
| J2 — Comparer le choix et préparer l'import | Comprendre différences, offres alternatives, prix vendeur et dépenses connues/manquantes | Corpus de déduplication et d'offres ambiguës ; contrats devises/prix/destination ; évolution du [dossier existant](../tasks/TASK-0158-impression-dossier-import.md). Montrer chaque source et date, conserver séparés les rapprochements incertains. Comparaison mobile de deux ou trois véhicules, valeurs absentes explicites et retour à la même recherche. Aucun total complet quand un poste obligatoire manque. |
| J3 — Retrouver sa sélection et recevoir les changements utiles | Reprendre sur un second appareil ; choisir nouvelles correspondances ou baisses de prix | Requêtes canoniques sauvegardées, ADR d'identité/conservation/effacement, stockage durable et événements idempotents. Deux sessions du même compte retrouvent les choix ; deux comptes restent isolés. Rejeu sans doublon logique, retrait non réexposé, pause et désabonnement effectifs. L'envoi effectif exige un ticket de canal distinct avec preuve de livraison. |
| J4 — Comparer le coût rendu et étendre les marchés | Comparer des coûts d'acquisition sur des bases compatibles ; élargir les pays et les usages | Par corridor : données nécessaires, sources officielles datées, règles versionnées, cas de référence et revue indépendante. Qualifier d'abord un corridor UE vers France ; hors UE, dont Corée, après qualification de l'origine, du change, des frais, taxes et homologation. Aucun pays automatiquement ouvert par le succès d'un autre. |

J0 reste la séquence de recette active. Le cadrage J1 et les contrats J2 peuvent avancer en lecture seule en parallèle. J2 et J3 ne sont pas obligatoirement séquentiels : après résolution de leurs dépendances respectives, ils peuvent être réalisés par propriétaires isolés. J4 dépend de la qualification de ses données et calculs ; il n'attend pas artificiellement toutes les notifications J3. Les références P0–P5 de la roadmap décrivent les horizons, pas une autorisation de sauter ces dépendances.

## Lots à rendre prêts

| Lot | Prochain résultat borné | Condition avant sélection |
| --- | --- | --- |
| 0204, diagnostic | Référence de couverture et fraîcheur, premières intentions acheteur et choix du segment pilote | Fiche complétée et revue ; fixtures en premier, lectures réelles seulement dans le périmètre déjà autorisé |
| Recherche et géographie | Budget et filtres exacts, rayon/pays, devise d'origine conservée, élargissement explicite en cas de zéro résultat | Résultats 0204, contrat de localisation/change si nécessaire ; aucune relaxation silencieuse |
| Rapprochement et comparaison | Offres regroupées uniquement si l'identité est suffisamment établie, différences utiles et lien source | Corpus annoté, mesure précision/rappel, séparation des quasi-jumeaux, correction/réversibilité et ADR du rapprochement |
| Dossier de coût | Depuis une sélection, distinguer sous-total connu, postes estimés et manquants | Contrat prix/devise/date/destination, inventaire des données ; réutiliser le dossier existant, sans inventer de moteur fiscal |
| Sélection durable | Favoris et recherches après reconnexion et sur deux appareils | ADR de frontière d'identité : [ADR-0038](../../docs/decisions/ADR-0038-private-catalogue-favorites.md) ne fournit actuellement qu'une portée opaque de session |
| Observations et alertes | Changement daté consultable puis notification choisie | Stockage/requêtes durables, fraîcheur/retraits, idempotence, consentement, canal et coût documentés |
| Compréhension du besoin | Phrase française convertie en critères éditables | Corpus annoté et parité avec recherche structurée ; ambiguïtés, négations, unités et critères non pris en charge testés. LLM facultatif, jamais source de données véhicule |
| Coût rendu calculé | Premier corridor chiffré, explicable et reproductible | [Readiness fiscale 0010](../tasks/TASK-0010-fiscal-rule-versioning-readiness.md) résolue pour le consommateur réel, règles exécutables qualifiées, hypothèses et abstention ; les guides officiels existants ne sont pas un calculateur |

## Mesures et vérification

- **Couverture utile** : par marché, segment, source, lot et instant, publier offres admises, champs manquants et échantillon de demandes satisfaites. Ne compter des véhicules uniques qu'après qualification du rapprochement ; sinon afficher « non mesuré ».
- **Fraîcheur et retraits** : âge de dernière observation distinct de première découverte et date d'indexation ; cadence/SLO à fixer par source et contrat. Tester suppression, expiration et révocation sur liste, fiche, médias, favoris, comparaison et alertes : aucune donnée retirée ne doit réapparaître dans le parcours autorisé.
- **Déduplication** : corpus avec vrais doublons et véhicules presque identiques ; publier effectifs, précision et rappel. Zéro fusion erronée sur les cas bloquants du corpus ne signifie pas zéro erreur en production. Conserver les ambiguïtés, leur raison et un moyen de corriger.
- **Décision mobile** : tâches de recherche → fiche → comparaison → source et reprise de liste, mesurées sur téléphone et bureau ; états vide, lent, erreur, hors ligne, champ inconnu, annonce retirée et session expirée. Clavier, lecteur d'écran, texte agrandi et captures selon la DoD ; budget recherche existant <500 ms p95 hors génération IA, avec protocole et taille du corpus consignés.
- **Coût comparable** : chaque poste porte nature, devise, provenance, date et hypothèses. Tester taux de change absent/périmé, frais vendeur inconnus, pays de vente différent de l'origine, donnée fiscale manquante et changement de date d'effet. Ne pas mélanger prix comptant et mensualité. Pas de classement « meilleur coût rendu » entre estimations incomplètes ou de périmètres différents.
- **Retour utile** : mesurer d'abord la reprise d'une sélection et les changements utiles consultés parmi les acheteurs ayant sauvegardé, puis le retour à sept jours sur une cohorte consentante. Définir instrumentation, minimisation et conservation avant collecte ; le catalogue actuel n'envoie pas de télémétrie de sélection. Aucun objectif commercial ni gain concurrentiel n'est déjà établi.

## Horizons conservés et déclencheurs

Les applications iOS/Android suivent une demande mobile observée et un contrat de synchronisation accepté. Les critères électriques avancés suivent la couverture des données de batterie et leur provenance. Le repère de prix et le Deal Score requièrent corpus, historique, comparables et règle d’abstention. Le Trust Score dépend séparément de l’identité, de la provenance et de l’historique, avec des raisons explicables et contestables ; la confiance mécanique ne se déduit pas d’un prix. Les nouveaux pays, flux concessionnaires directs, outils B2B et indices de marché suivent leurs droits, qualité, coûts et usages validés. Ces horizons restent dans le produit mondial ; ils ne sont pas des tâches READY.

## Exploitation et limites

Un lot de code donne lieu à ses propres logs/mesures, tests, migration et retour arrière. Une exposition privée déjà acceptée n'autorise pas de nouveaux lots de données, images, comptes ou pays. Les flux directs permis/licenciés sont préférés lorsque disponibles. Les définitions de `legal_status`, la séparation raw/canonique, la PostgreSQL autoritaire et les garde-fous IA restent ceux du dépôt.

Cette révision est documentaire : aucune donnée migrée, aucun abonnement ou coût externe engagé, aucun service modifié. Retour arrière : revert des documents en conservant les preuves et les contrats antérieurs. Acceptation de l'epic, état des tâches et preuve de livraison restent séparés.
