# Carte grise d’occasion — cas de référence calculés à la main

Ces cas fictifs fixent les attentes de l’étape B après revue de [l’ADR-0044](../decisions/ADR-0044-registration-cost-engine.md). Le [dossier officiel](registration-fr-sources.md) donne les extraits, les dates et les références indiqués ci-dessous.

## Hypothèses et calcul

Chaque ligne suppose une vente ordinaire à un particulier, un véhicule M1 de genre VP déjà immatriculé comme véhicule de tourisme en France, aucune modification ou situation particulière pertinente et un certificat définitif expédié. La région est celle du domicile habituel de l’acheteur. La date de calcul représente la délivrance réelle ou supposée du certificat.

Pour les lignes chiffrées, Y2 et Y3 sont non applicables et le total est **Y1 + 11,00 € (Y4) + 2,76 € (Y5)**. Y1 est le résultat de la multiplication du tarif par P.6 et par le coefficient applicable (1, ½ ou 0), arrondi à l’euro selon L. 161-5. Les valeurs avant arrondi restent exactes, y compris au demi-centime. Les références communes sont TERRITOIRE ET BASE, ÂGE, ARRONDI, GESTION et ACHEMINEMENT.

## Deux cas par région

Délivrance **2026-12-02**, essence, **5 CV**. Cas A première immatriculation le **2021-12-02**. Cas B première immatriculation le **2015-12-01**. Chaque région se réfère à sa ligne dans le [tableau des tarifs](registration-fr-sources.md#tarif-régional-par-cheval-fiscal-au-2-décembre-2026).

| Région | A — calcul Y1 | A — total (€) | B — calcul Y1 | B — total (€) |
| --- | --- | ---: | --- | ---: |
| Auvergne-Rhône-Alpes | 5 × 43 = 215 | 228,76 | 215 ÷ 2 = 107,50 → 108 | 121,76 |
| Bourgogne-Franche-Comté | 5 × 60 = 300 | 313,76 | 300 ÷ 2 = 150 | 163,76 |
| Bretagne | 5 × 60 = 300 | 313,76 | 300 ÷ 2 = 150 | 163,76 |
| Centre-Val de Loire | 5 × 60 = 300 | 313,76 | 300 ÷ 2 = 150 | 163,76 |
| Corse | 5 × 53 = 265 | 278,76 | 265 ÷ 2 = 132,50 → 133 | 146,76 |
| Grand Est | 5 × 60 = 300 | 313,76 | 300 ÷ 2 = 150 | 163,76 |
| Hauts-de-France | 5 × 43 = 215 | 228,76 | 215 ÷ 2 = 107,50 → 108 | 121,76 |
| Île-de-France | 5 × (54,95 + 14) = 344,75 → 345 | 358,76 | 344,75 ÷ 2 = 172,375 → 172 | 185,76 |
| Normandie | 5 × 60 = 300 | 313,76 | 300 ÷ 2 = 150 | 163,76 |
| Nouvelle-Aquitaine | 5 × 58 = 290 | 303,76 | 290 ÷ 2 = 145 | 158,76 |
| Occitanie | 5 × 59,50 = 297,50 → 298 | 311,76 | 297,50 ÷ 2 = 148,75 → 149 | 162,76 |
| Pays de la Loire | 5 × 51 = 255 | 268,76 | 255 ÷ 2 = 127,50 → 128 | 141,76 |
| Provence-Alpes-Côte d’Azur | 5 × 60 = 300 | 313,76 | 300 ÷ 2 = 150 | 163,76 |

## Veille et jour du changement de tarif

Essence, 5 CV, première immatriculation le 2021-01-01. Dans chaque paire, le véhicule, la vente et la demande peuvent être identiques. Seule la date de délivrance change. Les sources et dates des fenêtres sont les [changements récents](registration-fr-sources.md#changements-récents-et-bornes-documentées).

| Région | Délivrance | Calcul Y1 | Total (€) |
| --- | --- | --- | ---: |
| Corse | 2025-12-31 | 5 × 43 = 215 | 228,76 |
| Corse | 2026-01-01 | 5 × 53 = 265 | 278,76 |
| Provence-Alpes-Côte d’Azur | 2025-12-31 | 5 × 59 = 295 | 308,76 |
| Provence-Alpes-Côte d’Azur | 2026-01-01 | 5 × 60 = 300 | 313,76 |
| Nouvelle-Aquitaine | 2026-02-28 | 5 × 53 = 265 | 278,76 |
| Nouvelle-Aquitaine | 2026-03-01 | 5 × 58 = 290 | 303,76 |
| Île-de-France | 2026-02-28 | 5 × 54,95 = 274,75 → 275 | 288,76 |
| Île-de-France | 2026-03-01 | 5 × 68,95 = 344,75 → 345 | 358,76 |
| Hauts-de-France | 2026-03-31 | 5 × 42 = 210 | 223,76 |
| Hauts-de-France | 2026-04-01 | 5 × 43 = 215 | 228,76 |

## Énergie, âge et arrondi

| Région | Énergie et P.6 | Première immatriculation | Délivrance | Calcul Y1 | Total (€) | Règle exercée |
| --- | --- | --- | --- | --- | ---: | --- |
| Hauts-de-France | Électrique EL, 5 CV | 2021-01-01 | 2026-03-31 | 5 × 42 × 0 = 0 | 13,76 | Tarif nul avant bascule |
| Hauts-de-France | Électrique EL, 5 CV | 2021-01-01 | 2026-04-01 | 5 × 43 ÷ 2 = 107,50 → 108 | 121,76 | Demi-tarif énergie dès le jour d’effet |
| Hauts-de-France | Électrique EL, 4 CV | 2015-01-01 | 2026-04-01 | 4 × 43 ÷ 2 = 86 | 99,76 | Priorité L. 421-49 sur l’âge, à confirmer en revue |
| Hauts-de-France | Hybride essence/électricité, 5 CV | 2021-01-01 | 2026-04-01 | 5 × 43 = 215 | 228,76 | Hybride avec carburant hors L. 421-49 |
| Hauts-de-France | Hybride essence/électricité, 5 CV | 2015-01-01 | 2026-04-01 | 5 × 43 ÷ 2 = 107,50 → 108 | 121,76 | Demi-tarif d’âge pour hybride avec carburant |
| Normandie | Électrique EL, 5 CV | 2021-01-01 | 2026-12-02 | 5 × 60 = 300 | 313,76 | Pas de tarif énergie particulier dans cette région |
| Normandie | Électrique EL, 5 CV | 2015-01-01 | 2026-12-02 | 5 × 60 ÷ 2 = 150 | 163,76 | Âge applicable à un électrique hors tarif particulier |
| Occitanie | Essence, 3 CV | 2016-12-02 | 2026-12-01 | 3 × 59,50 = 178,50 → 179 | 192,76 | Veille du dixième anniversaire, arrondi de 0,50 |
| Occitanie | Essence, 3 CV | 2016-12-02 | 2026-12-02 | 3 × 59,50 ÷ 2 = 89,25 → 89 | 102,76 | Jour du dixième anniversaire, arrondi inférieur |

## Abstention et provenance

Pour les variantes ci-dessous, reprendre le cas A de la région indiquée et modifier seulement les faits cités. Les résultats suivent les [états du contrat](../decisions/ADR-0044-registration-cost-engine.md#résultats-et-explication).

| Variante | Résultat attendu |
| --- | --- |
| Normandie, puissance fiscale manquante ou deux valeurs P.6 incompatibles | Y1 non calculé. Y4 et Y5 calculés. Aucun total. |
| Hauts-de-France, énergie inconnue | Y1 non calculé. Aucune hypothèse de tarif plein. Y4 et Y5 calculés. Aucun total. |
| Bretagne, date de délivrance inconnue, date de cession seule | Y1 non calculé. L’interface demande une date de délivrance estimée. |
| Bretagne, version régionale absente ou deux versions concurrentes sur la même journée | Y1 non calculé. Raison et références des versions concurrentes si disponibles. |
| Normandie, annonce en Île-de-France | Résultat identique au cas A de Normandie, fondé sur le domicile attesté. |
| Île-de-France, délivrance supposée le 2027-01-01 | Y1 non calculé avec ce dossier. Le 14 €/CV a expiré et le barème 2027 complet reste à établir. Aucun total. |
| Occitanie, première immatriculation le 2016-02-29 et délivrance prévue le 2026-02-28 | Y1 non calculé si la convention de décompte de l’anniversaire n’est pas revue. |
| Import UE, DROM, utilitaire, collection ou transformation fiscalement pertinente | Hors périmètre. Aucun total. |
