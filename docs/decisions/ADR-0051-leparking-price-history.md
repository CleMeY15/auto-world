# ADR-0051 · Historique des prix observés sur la fiche Le Parking

Proposée le 16 décembre 2026 pour [TASK-0227](../../roadmap/tasks/TASK-0227-leparking-price-history.md). Pilote : Claude Opus 5.5.

## Contexte

Depuis [ADR-0050](ADR-0050-leparking-collecte-continue.md), la collecte continue relit chaque annonce Le Parking environ tous les quatre jours. Un contenu identique avance seulement `listing.last_seen`. Un contenu modifié ajoute une ligne `observation`, datée par `page.observed_at`. Le premier cycle complet s'est terminé le 14 décembre 2026. Le lecteur privé n'expose aujourd'hui que la dernière observation, dans `catalog_current`, et `old_price_eur`, l'ancien prix **déclaré par le vendeur**. L'acheteur ne peut donc pas savoir si AutoFindex a vu le prix baisser.

## Décision

1. **Donnée exposée.** Seule la suite des prix observés par AutoFindex est exposée pour une annonce affichable : instant d'observation UTC et prix en euros entiers, ou `null` si le prix n'est pas renseigné. Les observations successives au même prix sont fusionnées : un point n'apparaît que lorsque le prix change. Ni titre, ni URL, ni vendeur, ni autre champ.
2. **Distinction des sources.** Le prix observé par AutoFindex et l'ancien prix déclaré par le vendeur (`old_price_eur`) restent deux informations distinctes à l'écran et dans le contrat. Aucune variation n'est calculée à partir de `old_price_eur`.
3. **Fenêtre de droit.** L'historique n'est servi que pour une annonce que le lecteur affiche déjà : éligible, non retirée (`withdrawn_at IS NULL`) et dans la fenêtre de publication évaluée par `leparking-catalog-grant.mjs` ([ADR-0046](ADR-0046-private-catalog-leparking.md)). Les observations antérieures au début de la permission sont exclues. Une annonce retirée ou hors fenêtre répond 404, comme sa fiche. Une annonce affichable dont aucun changement de prix n'a été observé depuis le début de la permission répond 200 avec une liste vide : son prix est inchangé depuis au moins cette date (révision du 16 décembre après la revue 1).
4. **Accès SQL.** La migration Le Parking `010` crée une vue étroite `aw_leparking.price_history(source_listing_id, observed_at, price_eur)` déclarée `WITH (security_barrier)` et filtrée sur `withdrawn_at IS NULL`, afin qu'aucune fonction fournie par le lecteur ne s'évalue avant ce filtre, et accorde `SELECT` sur cette seule vue au rôle du lecteur `af_rust_export_reader`. Le lecteur n'obtient aucun droit sur `observation`, `page` ou `listing`. L'index existant `observation_listing_history(source_listing_id, page_id)` sert la lecture ; un index supplémentaire n'est ajouté que si la mesure de performance le justifie.
5. **Bornes.** De 0 à 50 changements, les plus récents, triés du plus ancien au plus récent, avec un indicateur `truncated`. Délai SQL de 300 ms. Une erreur d'historique ne fait jamais échouer la fiche.
6. **Activation.** L'affichage web est conditionné par l'indicateur `AUTOFIND_PRICE_HISTORY=1`, absent par défaut. L'application de la migration 010 sur la base réelle et l'activation de l'indicateur exigent l'accord nommé du propriétaire.

## Conséquences

- Base des alertes de baisse de prix de M3, sans les déclencher : aucun abonnement, événement ni notification n'est créé ici.
- Les données d'avant ADR-0050 (balayages mensuels) peuvent contenir des observations répétées au même prix ; la fusion du point 1 les neutralise.
- Le volume de `observation` croît avec le taux de changement ; la capacité suit [l'étude de capacité](../operations/LEPARKING_CAPACITE.md).
- Le premier point affiché est le premier relevé autorisé, pas nécessairement un changement : un prix modifié juste avant le début de la permission apparaît comme « Prix inchangé depuis le … » à la date de ce relevé. La liste vide et le point unique décrivent tous deux un prix stable dans la fenêtre ; le premier libellé ne donne pas de date faute de relevé autorisé.
- `security_barrier` empêche l'évaluation des fonctions du lecteur avant le filtre de retrait, mais pas l'observation des plans : sous le rôle lecteur, `EXPLAIN ANALYZE` peut révéler le nombre d'observations d'une annonce retirée, sans identifiant nouveau ni prix. Limite connue de PostgreSQL, acceptée pour ce rôle interne (revue 2 du 16 décembre 2026).
- Retour arrière : désactiver l'indicateur web, puis appliquer `010.down.sql`, qui supprime la vue et le droit sans toucher aux observations.

## Hors périmètre

Évaluation de prix, repère de marché, Deal Score, historique véhicule multi-sources, rapprochement entre annonces, alertes. La voie Leboncoin n'est pas concernée ([ADR-0043](ADR-0043-leboncoin-stop-condition.md)).
