# Références marché et décisions produit — 30 novembre 2026

## Question et méthode

Le propriétaire souhaite réunir trois objectifs : trouver le meilleur achat, comparer le coût total d'un import et couvrir un maximum de pays et d'annonces. Cette étude informe la [roadmap](../../ROADMAP.md) et l'[epic acheteur](../../roadmap/epics/EPIC-001-buyer-decision.md).

Six références ont été choisies pour des capacités complémentaires : deux agrégateurs, AutoTempest et AutoUncle, et quatre places de marché offrant des parcours acheteurs utiles, CarGurus, mobile.de, AutoScout24 et La Centrale. Ce choix n'est pas un classement de parts de marché ou de qualité. Les pages officielles ont été consultées le 30 novembre 2026. Elles établissent des fonctions documentées et les affirmations de leurs éditeurs ; aucun test connecté, achat, audit visuel, mesure de précision ou de délai d'alerte n'a été réalisé. Les constats ci-dessous ne donnent aucun droit d'acquisition ou de réutilisation des annonces.

## Capacités documentées et enseignements

| Référence / marché étudié | Constat et source primaire | Choix pour Auto World | Limite à conserver |
| --- | --- | --- | --- |
| AutoTempest / États-Unis et Canada | Une recherche rassemble les résultats de partenaires et propose séparément des liens de recherche vers d'autres sites. Les filtres et l'accès web mobile sont documentés. [Fonctionnement](https://www.autotempest.com/how-autotempest-works) | Distinguer offres effectivement accessibles, couverture mesurée et éventuel départ vers un site externe. Conserver les critères lors du changement de marché. | Un lien externe ne constitue ni une annonce indexée ni un partenariat. La liste publique de partenaires peut évoluer. |
| AutoUncle / France | L'évaluation compare les prix demandés et les caractéristiques d'offres similaires ; elle peut être absente faute de données et perdre en précision si les comparables sont rares ou les attributs erronés. [FAQ](https://www.autouncle.fr/fr/faq) | Expliquer les comparables et prévoir l'abstention avant d'ajouter un repère de prix. | Le prix demandé n'est pas le prix de transaction ; l'évaluation ne prouve ni l'état mécanique ni le coût d'import. |
| CarGurus / États-Unis | Le guide décrit filtres, comparaison, repère de prix, frais divulgués, historique et alertes, selon disponibilité. [Guide acheteur](https://www.cargurus.com/about/how-cargurus-works) | Rendre compréhensibles le prix de référence, les frais connus et les changements observés avant le contact vendeur. | La présence d'un outil ne prouve pas sa précision ou sa couverture pour Auto World. |
| mobile.de / Allemagne | Les guides présentent les filtres détaillés, les recherches enregistrées et les alertes, ainsi que le filtre par certificat de batterie, la date du test à vérifier sur le document et la distinction entre test vendeur et test externe. [Recherche](https://www.mobile.de/magazin/artikel/suchtipps-die-mobile-de-detailsuche-29286) · [Batterie](https://www.mobile.de/magazin/artikel/elektromobilitaet/batteriezertifikat) | Filtres progressifs par besoin ; pour l'électrique, distinguer autonomie annoncée, mesure de santé et preuve datée. | Un certificat présent n'est pas une garantie de santé actuelle. Les filtres spécialisés dépendent de la couverture réelle des champs. |
| AutoScout24 / Allemagne | Les repères de prix prévoient l'absence d'indication ; leurs hypothèses excluent notamment certains effets régionaux et les réimports. Les favoris donnent accès à la comparaison et au suivi. [Évaluation](https://www.autoscout24.de/promo-lp/preisbewertung/) · [Sélection](https://www.autoscout24.de/promo-lp/fahrzeuge-merken/) | Une sélection doit mener à une décision puis à un suivi ; les bases de comparaison de prix restent explicites. | Une estimation nationale ne peut pas être appliquée telle quelle à un achat transfrontalier. |
| La Centrale / France | La FAQ distingue favori, recherche enregistrée et activation facultative d'email. Les services référencent la Cote et, pour les véhicules immatriculés en France, Autoviza. [FAQ](https://www.lacentrale.fr/faq/comment-rechercher-et-consulter-une-annonce) · [Services](https://www.lacentrale.fr/services) | Sauvegarder sans imposer l'abonnement ; identifier le fournisseur et le périmètre d'une vérification. | Un rapport national ne couvre pas automatiquement l'histoire internationale d'un véhicule. |

Deux observations complètent cette matrice :

- AutoTempest documente un historique de prix par annonce et des tendances reposant sur des annonces présentes et passées. Cela encourage la conservation précoce des observations, sans les assimiler à des ventes conclues. [Historique, février 2025](https://blog.autotempest.com/2025/02/06/5823) · [Tendances, juin 2025](https://blog.autotempest.com/2025/06/24/new-feature-price-trends-search).
- CarGurus annonce le 16 novembre une évolution de l'IMV au **9 décembre 2026**, incorporant les frais vendeur divulgués ; les taxes et l'immatriculation restent exclues du calcul annoncé. C'est une évolution future au jour de cette étude, pas une capacité déjà vérifiée. Le terme « tout compris » doit toujours préciser son périmètre. [Annonce de l'éditeur](https://dealers.cargurus.com/blog/upcoming-update-to-instant-market-value).

La page publique de Le Parking a renvoyé HTTP 403 pendant la recherche. Aucune conclusion fonctionnelle actuelle n'est tirée de cette référence ; aucun contournement n'a été entrepris.

## Décisions proposées pour Auto World

Ces décisions sont notre synthèse, pas des résultats mesurés chez les concurrents.

1. **Une promesse commune aux trois ambitions.** Trouver des offres dans plusieurs pays, comparer des véhicules réellement distincts et comprendre leur coût d'acquisition pour la destination choisie. La France est la première destination à qualifier ; l'Europe, la Corée et les autres marchés restent dans la trajectoire mondiale.
2. **La couverture utile précède le volume affiché.** Mesurer les offres admises, les champs exploitables, la fraîcheur et les véhicules distincts quand leur rapprochement est validé. Un compteur de pages ou de publications ne prouve pas le choix disponible pour un acheteur.
3. **La sélection devient le fil du parcours.** Conserver critères, tri et position ; comparer deux ou trois candidats ; retrouver les choix et les évolutions. Réutiliser les fonctions déjà livrées avant d'ajouter des écrans.
4. **L'import est visible dès le parcours V1.** Faire évoluer le dossier existant vers des postes connus, estimés et inconnus. Le calcul complet vient par corridor qualifié. Un sous-total incomplet ne permet pas de désigner l'offre la moins chère rendue en France.
5. **La confiance repose d'abord sur des faits.** Afficher source, date d'observation, contradictions et vérifications disponibles. Séparer historique de l'annonce, historique du véhicule, estimation du prix et état mécanique.
6. **Les alertes suivent des recherches durables.** Sauvegarde, identité stable, consentement et événements idempotents précèdent les notifications. Un seuil relu dans une page n'est pas une alerte délivrée.
7. **L'IA facilite l'expression du besoin.** Elle traduit une phrase en critères visibles et corrigibles. Évaluer sa fidélité au formulaire et ses ambiguïtés ; conserver la recherche déterministe sans dépendance au modèle.

## Arbitrages et conditions de réexamen

- Une expansion fondée uniquement sur un nombre de sources accélérerait le compteur, mais pourrait multiplier doublons et offres périmées. Retenir des critères de qualité par marché, sans imposer un nombre de connecteurs comme preuve de succès.
- Un lancement centré uniquement sur la France simplifierait le travail initial, mais ne répondrait pas aux trois ambitions confirmées. Préserver les concepts multi-pays, devises et destination dès les contrats et qualifier chaque exposition séparément.
- Un assistant IA placé au centre dès maintenant pourrait simplifier la saisie, mais ne résoudrait pas les prix manquants et la fraîcheur. Son corpus d'évaluation peut avancer en parallèle ; sa priorité de livraison dépend des difficultés d'expression réellement observées.
- Le diagnostic du 26 novembre sur deux lots privés comptait 1 022 identifiants de publication et 22 prix vérifiés. C'est une observation historique et bornée, pas la couverture actuelle ni un nombre de véhicules uniques. [ADR-0037](../decisions/ADR-0037-private-postgres-catalog.md). Le prochain diagnostic doit confirmer où investir.

La suite est définie par l'[epic et ses critères de passage](../../roadmap/epics/EPIC-001-buyer-decision.md). Les contrats de droits, de sécurité et de données du dépôt restent applicables. Aucune formule fiscale, intégration fournisseur, publication ou collecte n'est décidée par ce benchmark.

## Complément demandé : SalvageAlert

Voir l’[étude complémentaire](SALVAGEALERT-2026-11-30.md) et le [contrat de design](../../DESIGN.md#proposed-decision-flow--salvagealert-reference). Elle porte sur la présentation officielle de l’extension et deux captures, l’accès au site étant bloqué. Cette portée limitée est distincte du benchmark ci-dessus ; elle ne constitue pas un test de fluidité ni une comparaison de performances.
