# Révision de la roadmap à partir des références marché

## Besoin et décision

Demande du propriétaire : revoir la roadmap à partir des meilleurs agrégateurs ; conserver ensemble meilleur achat, import au coût total et couverture internationale. Travail documentaire, sans implémentation de fonctionnalités ni opération de production. Base : `6dcc3e155cae350907ea7a0808b5db5f4cc54a78`, branche `docs/buyer-roadmap-market-benchmark`.

Le [benchmark](../../docs/product/MARKET_BENCHMARK_2026-11-30.md) fournit les faits externes, leurs limites et les arbitrages. La [roadmap](../../ROADMAP.md) porte la direction courante ; l'[epic](../../roadmap/epics/EPIC-001-buyer-decision.md) porte les critères des jalons ; ce plan ne duplique pas leurs contrats.

## Étapes

1. Rechercher les pages officielles de six références complémentaires et séparer observation, annonce future et hypothèse produit.
2. Confronter les capacités documentées aux acquis distincts du prototype et du catalogue, ainsi qu'aux dépendances de données, droits et sécurité.
3. Réorganiser ROADMAP, préserver l'historique, aligner CURRENT et PRODUCT_UX ; cadrer EPIC-001 et un premier diagnostic 0204 en DRAFT.
4. Faire relire en contexte indépendant, corriger les incohérences, vérifier les liens locaux, l'archive, le diff et les secrets ; consigner les limites de livraison.

## Acceptation vérifiable

- Les trois ambitions apparaissent dans le parcours, les jalons et leurs dépendances ; la Corée et les autres marchés ne sont pas exclus.
- Chaque référence externe est liée à une page officielle et une date de consultation ; aucune prétention de classement ou test UX concurrent n'est inventée.
- Les anciens checkpoints sont conservés avec leur contenu et leurs liens ; les mentions de version servie sont rapprochées du reçu existant sans prétendre à un nouveau test de production.
- Chaque jalon définit un résultat et une preuve ; les objectifs proposés sont distingués des mesures réalisées. Aucun nouveau ticket n'est déclaré exécuté ou Done.
- L'import distingue prix vendeur, sous-total, estimation et coût complet. Les nouveaux calculs, sources, identités et canaux conservent leurs décisions et qualifications propres.
- Les documents seuls passent les contrôles de cohérence, liens et secrets applicables ; les gates de code/UI sont non applicables à ce diff et les gates CI imposés ne sont pas supprimés.

## Risques et vérification

Une roadmap trop large peut recréer un MVP interminable : jalons acheteur, tickets bornés et dépendances explicites. Une référence concurrente peut être une promesse commerciale : citer et limiter la conclusion. Une ancienne preuve peut être prise pour un état actuel : séparer historique, reçu et validation actuelle. Un objectif chiffré peut devenir un faux résultat : le qualifier comme proposé et exiger un dénominateur.

Coordination/rédaction : Codex gpt-6-astra, effort ultra ; analyses préalables Codex gpt-6.2-sol/high et gpt-6.2-astra/high. Revues distinctes en lecture seule. Pas de changement de fournisseur ; un auteur dans ce checkout. Coûts et gains non mesurés. Résultats de vérification : [validation](../../docs/validation/ROADMAP-2026-11-30.md).

Le prochain travail de code reste la séquence 0200/0199 existante. Les nouveaux lots requièrent leur DoR et leurs contrats ; aucune exécution automatique de l'epic n'est lancée par ce plan.
