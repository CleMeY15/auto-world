# Carte grise d’occasion — cas de référence calculés à la main

Ces cas fictifs fixent les attentes de l’étape B après revue de [l’ADR-0044](../decisions/ADR-0044-registration-cost-engine.md). Le [dossier officiel](registration-fr-sources.md) donne les extraits, les dates et les références indiqués ci-dessous.

## Hypothèses et calcul

Chaque ligne suppose une vente ordinaire à un particulier, un véhicule M1 de genre VP déjà immatriculé comme véhicule de tourisme en France, aucune modification ou situation particulière pertinente et un certificat définitif expédié. Sauf mention d’un CPI taxable, le définitif de mutation est le titre fiscalement pertinent et la région est celle du domicile habituel de l’acheteur. La date de calcul représente la délivrance réelle ou supposée du titre qui déclenche la taxe.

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

Essence, 5 CV, première immatriculation le 2021-01-01. Dans chaque paire, le véhicule, la vente et la demande peuvent être identiques. Seule la date de délivrance change. Les bascules du Centre-Val de Loire (budget régional, p. 183), de Bourgogne-Franche-Comté (dossier CESER, p. 11), de Corse (25/162 AC), de Provence-Alpes-Côte d’Azur (24-0493 et 25-0397) et d’Île-de-France (CR 2023-055 et loi de finances 2026) sont reliées à leurs preuves dans le [tableau des tarifs](registration-fr-sources.md#tarif-régional-par-cheval-fiscal-au-2-décembre-2026) et les [changements récents](registration-fr-sources.md#changements-récents-et-bornes-documentées).

| Région | Délivrance | Calcul Y1 | Total (€) |
| --- | --- | --- | ---: |
| Centre-Val de Loire | 2024-12-31 | 5 × 55 = 275 | 288,76 |
| Centre-Val de Loire | 2025-01-01 | 5 × 60 = 300 | 313,76 |
| Bourgogne-Franche-Comté | 2025-06-30 | 5 × 55 = 275 | 288,76 |
| Bourgogne-Franche-Comté | 2025-07-01 | 5 × 60 = 300 | 313,76 |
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

## CPI taxable et territoire

Essence, 5 CV, première immatriculation le 2021-01-01. Le CPI est délivré pour la mutation et déclenche Y1 et Y4 le 31 mars 2026. Le définitif du 1er avril reprend les mêmes informations. Y4 reste dû une seule fois (11 €) et Y5 vaut 2,76 € pour le définitif expédié. [Sources ÉVÉNEMENT et TERRITOIRE ET BASE](registration-fr-sources.md#règles-communes-et-régionales).

| Domicile habituel | Région où la demande de CPI est adressée | Calcul Y1 | Total (€) |
| --- | --- | --- | ---: |
| Hauts-de-France | Hauts-de-France | 5 × 42 = 210 | 223,76 |
| Normandie | Hauts-de-France | 5 × 42 = 210 | 223,76 |
| Normandie | Inconnue | Y1 non calculé. Y4 et Y5 calculés. | Aucun |

Dans la première ligne, 215 € correspondrait au tarif hors CPI du 1er avril. Dans la deuxième, 300 € correspondrait au tarif normand d’un titre non provisoire. Dans les deux cas, le CPI fixe le tarif à 42 €/CV le 31 mars.

## Énergie, âge et arrondi

| Région | Énergie et P.6 | Première immatriculation | Délivrance | Calcul Y1 | Total (€) | Règle exercée |
| --- | --- | --- | --- | --- | ---: | --- |
| Hauts-de-France | Électrique EL, 5 CV | 2021-01-01 | 2026-03-31 | 5 × 42 × 0 = 0 | 13,76 | Tarif nul avant bascule |
| Hauts-de-France | Électrique EL, 5 CV | 2021-01-01 | 2026-04-01 | 5 × 43 ÷ 2 = 107,50 → 108 | 121,76 | Demi-tarif énergie dès le jour d’effet |
| Hauts-de-France | Électrique EL, 4 CV | 2015-01-01 | 2026-04-01 | 4 × 43 ÷ 2 = 86 | 99,76 | Demi-tarif énergie unique selon L. 421-45 et L. 421-49 |
| Hauts-de-France | Hybride essence/électricité, 5 CV | 2021-01-01 | 2026-04-01 | 5 × 43 = 215 | 228,76 | Hybride avec carburant hors L. 421-49 |
| Hauts-de-France | Hybride essence/électricité, 5 CV | 2015-01-01 | 2026-04-01 | 5 × 43 ÷ 2 = 107,50 → 108 | 121,76 | Demi-tarif d’âge pour hybride avec carburant |
| Normandie | Électrique EL, 5 CV | 2021-01-01 | 2026-12-02 | 5 × 60 = 300 | 313,76 | Pas de tarif énergie particulier dans cette région |
| Normandie | Électrique EL, 5 CV | 2015-01-01 | 2026-12-02 | 5 × 60 ÷ 2 = 150 | 163,76 | Âge applicable à un électrique hors tarif particulier |
| Occitanie | Essence, 3 CV | 2016-12-02 | 2026-12-01 | 3 × 59,50 = 178,50 → 179 | 192,76 | Veille du dixième anniversaire, arrondi de 0,50 |
| Occitanie | Essence, 3 CV | 2016-12-02 | 2026-12-02 | 3 × 59,50 ÷ 2 = 89,25 → 89 | 102,76 | Jour du dixième anniversaire, arrondi inférieur |

### Majoration francilienne à 4 CV

Reprendre les dates et l’énergie des cas A et B d’Île-de-France, avec 4 CV. À 5 CV, les cas A et B donnent respectivement 345 € et 172 € de Y1.

| Cas | Calcul Y1 | Total (€) |
| --- | --- | ---: |
| A, plein tarif | 4 × (54,95 + 14) = 275,80 → 276 | 289,76 |
| B, demi-tarif d’âge | 4 × (54,95 + 14) ÷ 2 = 137,90 → 138 | 151,76 |

## Abstention et provenance

Pour les variantes ci-dessous, reprendre le cas A de la région indiquée et modifier seulement les faits cités. Les résultats suivent les [états du contrat](../decisions/ADR-0044-registration-cost-engine.md#résultats-et-explication).

| Variante | Résultat attendu |
| --- | --- |
| Normandie, puissance fiscale manquante ou deux valeurs P.6 incompatibles | Y1 non calculé. Y4 et Y5 calculés. Aucun total. |
| Hauts-de-France, énergie inconnue | Y1 non calculé. Aucune hypothèse de tarif plein. Y4 et Y5 calculés. Aucun total. |
| Bretagne, date de délivrance inconnue, date de cession seule | Y1 et Y4 non calculés. Demander le titre, la démarche et la date réelle ou estimée de délivrance. |
| Bretagne, date de paiement connue sans rattachement au titre fiscalement pertinent ou à la démarche | Y1 et Y4 non calculés. Aucun total. |
| Bretagne, version régionale absente ou deux versions concurrentes sur la même journée | Y1 non calculé. Raison et références des versions concurrentes si disponibles. |
| Normandie, annonce en Île-de-France | Résultat identique au cas A de Normandie, fondé sur le domicile attesté. |
| Île-de-France, délivrance supposée le 2027-01-01 | Y1 non calculé avec ce dossier. Le 14 €/CV a expiré et le barème 2027 complet reste à établir. Aucun total. |
| Hauts-de-France, essence 5 CV, première immatriculation le 2016-02-29, titre de mutation taxable délivré le 2026-02-28 | Y1 non calculé. Le tarif du jour est de 42 €/CV. Les deux conventions conduiraient à 105 € ou 210 € de Y1. Y4 et Y5 sont calculés. |
| Normandie, test de contrat avec changement hypothétique de Y5 entre délivrance et expédition | Y5 seul non calculé si les dates conduisent à deux montants et qu’aucune règle validée ne tranche. Y1 et Y4 sont calculés. Aucun total. |
| Import UE, DROM, utilitaire, collection ou transformation fiscalement pertinente | Hors périmètre. Aucun total. |

## Passage au 1er janvier 2027

[Sources au 14/12/2026](registration-fr-sources.md#tarifs-au-1er-janvier-2027). Chaque colonne est une **alternative** de délivrance et d’expédition le même jour, en date civile de Paris, sans CPI. Mutation ordinaire selon les hypothèses initiales. Dans les deux colonnes, **Y4 = 11 € et Y5 = 2,76 €**. Dès que Y1 manque, ne produire aucun total. Aucun projet de loi n’entre dans les montants.

| Domicile, motorisation, P.6 et première immatriculation | 31/12/2026 | 01/01/2027 |
| --- | --- | --- |
| Île-de-France, essence, 5 CV, 01/06/2022 | Base 54,95 + majoration 14. Y1 = 344,75 → **345 €**, total **358,76 €**. | Nouvelle base 59,95. Fin des 14 €. Majoration applicable à confirmer, Y1 non calculé. Le vote du 09/12 ne justifie pas 13 € dès janvier. |
| Île-de-France, gazole, 5 CV, 01/01/2017 | Neuf ans révolus, Y1 **345 €**, total **358,76 €**. | Dixième anniversaire, demi-tarif sur base et majoration ensemble. Y1 non calculé tant que la majoration manque. |
| Corse, essence, 5 CV, 31/12/2016 | Dix ans, Y1 = 53 × 5 ÷ 2 = 132,50 → **133 €**, total **146,76 €**. | Fin de l’exercice de 25/162 AC. La prévision budgétaire ne suffit pas à prolonger le tarif. Y1 non calculé. |
| Hauts-de-France, électrique EL, 5 CV, 01/01/2017 | Base et modulation hors couverture depuis le 03/12. Y1 non calculé. | Ni base ni modulation confirmées. Le dixième anniversaire ne permet pas de substituer le demi-tarif d’âge à une règle énergie inconnue. Y1 non calculé. |

**Rejeu.** Dans la [publication historique](../../packages/fiscal-rules/src/registration-fr-2026-12-02.ts) `fr-occasion-vp-2026-12-02.2`, la base ordinaire de onze régions s’arrête au 02/12/2026 inclus. Les appels à `base` pour COR et IDF passent `yearEnd` comme borne de **couverture**. Les deux bases et la majoration de 14 € couvrent donc encore le 31/12, contrairement aux séries énergie et hybrides. Le jeu actuel reproduit les quatre lignes. Un futur jeu doit préserver ce rejeu sans prolonger les montants de décembre en janvier.

**Variante import, contrôle isolé de Y3.** Reprendre le [cas d’usage du dossier malus](import-de-fr/malus.md), M1 essence WLTP sans droit particulier, première mondiale allemande le 01/01/2026, premier titre français, 110 g/km, 1 509 kg, compteur au titre 25 000 km. Le barème 2026 donne 100 € de CO₂ et 10 × 10 € de masse avant décote dans les deux scénarios. Le plafond ne joue pas.

- 31/12/2026, douze mois après arrondi supérieur, ancienneté 12 %, pas de décote d’usage. Y3 = 88 + 88 = **176 €**.
- 01/01/2027, douze mois, 25 000 × 365 / 365 = 25 000 km/an, usage 1 % en plus des 12 %. Y3 = 87 + 87 = **174 €**. Si le kilométrage décisif manque, Y3 non calculé. Le changement de date française ne sélectionne pas la grille WLTP 2027.
