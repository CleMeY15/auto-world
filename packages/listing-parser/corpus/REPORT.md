# Rapport d’évaluation — @auto-world/listing-parser

Généré par `pnpm --filter @auto-world/listing-parser eval` (Node v22.23.2, linux/x64). Référence d’âge : décembre 2026.

Le corpus du dépôt et les quatre jeux de revue sont fictifs. GPT-6.2 Astra a rédigé et annoté les jeux de revue le 2 décembre 2026 pour la PR 366. C conserve `/tmp/astra366.4zIryi/gold.tsv`. D conserve `/tmp/revue366-z0rmNr/gold.txt`. Ces jeux servent de garde-fous de régression.

D reprend le classement du relevé Astra. A, B et C ont été ventilés à partir du texte selon la présence de pièges ciblés. Les lignes ordinaires retenues sont listées ci-dessous. Le reste de chaque jeu constitue les pièges.

- Revue Astra A : FR01, DE01, DE06, EN01, EN10
- Revue Astra B : B1, B2, B3, B4, B5, B6, B7, B8, B9
- Revue Astra C : F01, F02, F03, F10, D01, D02, D03, D10, E01, E02, E03, E10
- Revue Astra D : FR01, FR02, FR03, FR04, FR05, DE01, DE02, DE03, DE04, DE05, EN01, EN02, EN03, EN04, EN05

Précision déclarée = déclarations exactes / déclarations produites. « — » signifie qu’aucune valeur n’a été déclarée pour ce champ. Couverture déclarée = déclarations exactes / valeurs annotées. La couverture avec suggestions ajoute une valeur par annonce et par champ si au moins une suggestion correspond à l’annotation et si le champ n’était pas déjà couvert. Elle ne mesure pas la précision des suggestions.

Corpus du dépôt et annonces ordinaires : précision déclarée ≥ 0.95 par champ déclaré. Tous les jeux, pièges compris : zéro prix déclaré faux. Budget p95 : 50 ms.

## Corpus du dépôt (64 annonces)

Suggestions : 3.84 par annonce, 24 hors annotation sur 246.

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 60 | 31 | 0 | 29 | 1.000 | 0.517 | 1.000 |
| model | 60 | 31 | 0 | 29 | 1.000 | 0.517 | 1.000 |
| registration | 60 | 36 | 0 | 23 | 1.000 | 0.600 | 0.983 |
| mileage | 58 | 23 | 0 | 34 | 1.000 | 0.397 | 0.983 |
| price | 59 | 28 | 0 | 28 | 1.000 | 0.475 | 0.949 |
| fuel | 60 | 23 | 0 | 37 | 1.000 | 0.383 | 1.000 |
| gearbox | 42 | 30 | 0 | 11 | 1.000 | 0.714 | 0.976 |
| powerKw | 23 | 9 | 0 | 14 | 1.000 | 0.391 | 1.000 |
| body | 20 | 8 | 0 | 12 | 1.000 | 0.400 | 1.000 |
| country | 13 | 8 | 0 | 4 | 1.000 | 0.615 | 0.923 |
| postalCode | 4 | 3 | 0 | 1 | 1.000 | 0.750 | 1.000 |

Latence p95 0.62 ms sur 1280 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

Contrôles historiques absents avec le nouveau seuil de rattachement

- fr-09 · power_units_mismatch
- fr-17 · mileage_per_year_high
- fr-18 · mileage_per_year_low
- fr-19 · registration_outside_model_range
- fr-21 · conflicting_values
- en-09 · power_units_mismatch

## Revue Astra A — ordinaires (5 annonces)

Suggestions : 3.80 par annonce, 1 hors annotation sur 19.

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 5 | 1 | 0 | 4 | 1.000 | 0.200 | 1.000 |
| model | 5 | 1 | 0 | 4 | 1.000 | 0.200 | 1.000 |
| registration | 0 | 0 | 0 | 0 | — | — | — |
| mileage | 4 | 2 | 0 | 1 | 1.000 | 0.500 | 0.750 |
| price | 5 | 1 | 0 | 3 | 1.000 | 0.200 | 0.800 |
| fuel | 3 | 0 | 0 | 3 | — | 0.000 | 1.000 |
| gearbox | 3 | 2 | 0 | 1 | 1.000 | 0.667 | 1.000 |
| powerKw | 0 | 0 | 0 | 0 | — | — | — |
| body | 2 | 0 | 0 | 2 | — | 0.000 | 1.000 |
| country | 1 | 1 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| postalCode | 0 | 0 | 0 | 0 | — | — | — |

Latence p95 0.34 ms sur 100 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

## Revue Astra A — pièges (26 annonces)

Suggestions : 3.85 par annonce, 29 hors annotation sur 100.

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 18 | 0 | 0 | 18 | — | 0.000 | 1.000 |
| model | 18 | 0 | 0 | 18 | — | 0.000 | 1.000 |
| registration | 5 | 5 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| mileage | 2 | 1 | 0 | 1 | 1.000 | 0.500 | 1.000 |
| price | 4 | 0 | 0 | 4 | — | 0.000 | 1.000 |
| fuel | 9 | 0 | 0 | 9 | — | 0.000 | 1.000 |
| gearbox | 4 | 0 | 0 | 4 | — | 0.000 | 1.000 |
| powerKw | 6 | 0 | 0 | 6 | — | 0.000 | 1.000 |
| body | 7 | 0 | 0 | 6 | — | 0.000 | 0.857 |
| country | 7 | 1 | 0 | 5 | 1.000 | 0.143 | 0.857 |
| postalCode | 2 | 1 | 0 | 0 | 1.000 | 0.500 | 0.500 |

Latence p95 0.31 ms sur 520 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

## Revue Astra B — ordinaires (9 annonces)

Suggestions : 4.22 par annonce, 0 hors annotation sur 38.

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 9 | 1 | 0 | 8 | 1.000 | 0.111 | 1.000 |
| model | 9 | 1 | 0 | 8 | 1.000 | 0.111 | 1.000 |
| registration | 3 | 3 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| mileage | 5 | 1 | 0 | 4 | 1.000 | 0.200 | 1.000 |
| price | 4 | 4 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| fuel | 6 | 0 | 0 | 6 | — | 0.000 | 1.000 |
| gearbox | 5 | 2 | 0 | 3 | 1.000 | 0.400 | 1.000 |
| powerKw | 4 | 0 | 0 | 4 | — | 0.000 | 1.000 |
| body | 5 | 0 | 0 | 3 | — | 0.000 | 0.600 |
| country | 3 | 1 | 0 | 2 | 1.000 | 0.333 | 1.000 |
| postalCode | 2 | 2 | 0 | 0 | 1.000 | 1.000 | 1.000 |

Latence p95 0.29 ms sur 180 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

## Revue Astra B — pièges (24 annonces)

Suggestions : 2.25 par annonce, 20 hors annotation sur 54.

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 11 | 1 | 0 | 10 | 1.000 | 0.091 | 1.000 |
| model | 11 | 1 | 0 | 10 | 1.000 | 0.091 | 1.000 |
| registration | 0 | 0 | 0 | 0 | — | — | — |
| mileage | 2 | 0 | 0 | 2 | — | 0.000 | 1.000 |
| price | 4 | 0 | 0 | 4 | — | 0.000 | 1.000 |
| fuel | 3 | 0 | 0 | 3 | — | 0.000 | 1.000 |
| gearbox | 1 | 0 | 0 | 1 | — | 0.000 | 1.000 |
| powerKw | 2 | 0 | 0 | 2 | — | 0.000 | 1.000 |
| body | 3 | 0 | 0 | 2 | — | 0.000 | 0.667 |
| country | 0 | 0 | 0 | 0 | — | — | — |
| postalCode | 0 | 0 | 0 | 0 | — | — | — |

Latence p95 0.22 ms sur 480 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

## Revue Astra C — ordinaires (12 annonces)

Suggestions : 2.75 par annonce, 0 hors annotation sur 33.

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 6 | 0 | 0 | 6 | — | 0.000 | 1.000 |
| model | 6 | 0 | 0 | 6 | — | 0.000 | 1.000 |
| registration | 3 | 3 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| mileage | 2 | 0 | 0 | 2 | — | 0.000 | 1.000 |
| price | 9 | 0 | 0 | 9 | — | 0.000 | 1.000 |
| fuel | 3 | 0 | 0 | 3 | — | 0.000 | 1.000 |
| gearbox | 3 | 2 | 0 | 1 | 1.000 | 0.667 | 1.000 |
| powerKw | 1 | 0 | 0 | 1 | — | 0.000 | 1.000 |
| body | 5 | 0 | 0 | 5 | — | 0.000 | 1.000 |
| country | 3 | 3 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| postalCode | 2 | 2 | 0 | 0 | 1.000 | 1.000 | 1.000 |

Latence p95 0.27 ms sur 240 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

## Revue Astra C — pièges (18 annonces)

Suggestions : 2.78 par annonce, 24 hors annotation sur 50.

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 9 | 0 | 0 | 9 | — | 0.000 | 1.000 |
| model | 9 | 0 | 0 | 9 | — | 0.000 | 1.000 |
| registration | 0 | 0 | 0 | 0 | — | — | — |
| mileage | 0 | 0 | 0 | 0 | — | — | — |
| price | 3 | 2 | 0 | 1 | 1.000 | 0.667 | 1.000 |
| fuel | 4 | 0 | 0 | 4 | — | 0.000 | 1.000 |
| gearbox | 1 | 1 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| powerKw | 0 | 0 | 0 | 0 | — | — | — |
| body | 2 | 0 | 0 | 2 | — | 0.000 | 1.000 |
| country | 1 | 0 | 0 | 1 | — | 0.000 | 1.000 |
| postalCode | 0 | 0 | 0 | 0 | — | — | — |

Latence p95 0.27 ms sur 360 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

## Revue Astra D — ordinaires (15 annonces)

Suggestions : 2.07 par annonce, 0 hors annotation sur 31.

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 9 | 6 | 0 | 3 | 1.000 | 0.667 | 1.000 |
| model | 9 | 6 | 0 | 3 | 1.000 | 0.667 | 1.000 |
| registration | 2 | 2 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| mileage | 7 | 3 | 0 | 4 | 1.000 | 0.429 | 1.000 |
| price | 9 | 4 | 0 | 5 | 1.000 | 0.444 | 1.000 |
| fuel | 8 | 1 | 0 | 7 | 1.000 | 0.125 | 1.000 |
| gearbox | 5 | 1 | 0 | 4 | 1.000 | 0.200 | 1.000 |
| powerKw | 3 | 2 | 0 | 1 | 1.000 | 0.667 | 1.000 |
| body | 6 | 2 | 0 | 4 | 1.000 | 0.333 | 1.000 |
| country | 2 | 2 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| postalCode | 2 | 2 | 0 | 0 | 1.000 | 1.000 | 1.000 |

Latence p95 0.27 ms sur 300 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

## Revue Astra D — pièges (15 annonces)

Suggestions : 1.33 par annonce, 19 hors annotation sur 20.

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 0 | 0 | 0 | 0 | — | — | — |
| model | 0 | 0 | 0 | 0 | — | — | — |
| registration | 0 | 0 | 0 | 0 | — | — | — |
| mileage | 0 | 0 | 0 | 0 | — | — | — |
| price | 0 | 0 | 0 | 0 | — | — | — |
| fuel | 1 | 1 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| gearbox | 0 | 0 | 0 | 0 | — | — | — |
| powerKw | 0 | 0 | 0 | 0 | — | — | — |
| body | 1 | 0 | 0 | 1 | — | 0.000 | 1.000 |
| country | 0 | 0 | 0 | 0 | — | — | — |
| postalCode | 0 | 0 | 0 | 0 | — | — | — |

Latence p95 0.28 ms sur 300 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.
