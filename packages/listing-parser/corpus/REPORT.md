# Rapport d’évaluation — @auto-world/listing-parser

Généré par `pnpm --filter @auto-world/listing-parser eval` (Node v22.23.2, linux/x64). Référence d’âge : décembre 2026.

Les quatre jeux fictifs sont mesurés séparément. Les trois jeux de revue ont été rédigés et annotés par GPT-6.2 Astra le 2 décembre 2026 pour la PR 366. Le troisième conserve le fichier `gold.tsv` de la revue (source `/tmp/astra366.4zIryi/gold.tsv`). Ces jeux servent désormais de garde-fous de régression.

Précision déclarée = déclarations exactes / déclarations produites. « — » signifie qu’aucune valeur n’a été déclarée pour ce champ. Couverture déclarée = déclarations exactes / valeurs annotées. La couverture avec suggestions ajoute une valeur par annonce et par champ si au moins une suggestion correspond à l’annotation et si le champ n’était pas déjà couvert. Elle ne mesure pas la précision des suggestions.

Seuil : précision déclarée ≥ 0.95 par champ déclaré, zéro prix déclaré faux par jeu. Budget p95 : 50 ms.

## Corpus du dépôt (64 annonces)

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 60 | 32 | 0 | 28 | 1.000 | 0.533 | 1.000 |
| model | 60 | 32 | 0 | 28 | 1.000 | 0.533 | 1.000 |
| registration | 60 | 38 | 0 | 21 | 1.000 | 0.633 | 0.983 |
| mileage | 58 | 24 | 0 | 33 | 1.000 | 0.414 | 0.983 |
| price | 59 | 30 | 0 | 26 | 1.000 | 0.508 | 0.949 |
| fuel | 60 | 24 | 0 | 36 | 1.000 | 0.400 | 1.000 |
| gearbox | 42 | 31 | 0 | 10 | 1.000 | 0.738 | 0.976 |
| powerKw | 23 | 9 | 0 | 14 | 1.000 | 0.391 | 1.000 |
| body | 20 | 8 | 0 | 12 | 1.000 | 0.400 | 1.000 |
| country | 13 | 8 | 0 | 4 | 1.000 | 0.615 | 0.923 |
| postalCode | 4 | 3 | 0 | 1 | 1.000 | 0.750 | 1.000 |

Latence p95 0.58 ms sur 1280 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

Contrôles historiques absents avec le nouveau seuil de rattachement

- fr-09 · power_units_mismatch
- fr-18 · mileage_per_year_low
- fr-19 · registration_outside_model_range
- fr-21 · conflicting_values
- en-09 · power_units_mismatch

## Revue Astra A (31 annonces)

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 23 | 1 | 0 | 22 | 1.000 | 0.043 | 1.000 |
| model | 23 | 1 | 0 | 22 | 1.000 | 0.043 | 1.000 |
| registration | 5 | 5 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| mileage | 6 | 3 | 0 | 2 | 1.000 | 0.500 | 0.833 |
| price | 9 | 1 | 0 | 7 | 1.000 | 0.111 | 0.889 |
| fuel | 12 | 0 | 0 | 12 | — | 0.000 | 1.000 |
| gearbox | 7 | 2 | 0 | 5 | 1.000 | 0.286 | 1.000 |
| powerKw | 6 | 0 | 0 | 6 | — | 0.000 | 1.000 |
| body | 9 | 0 | 0 | 8 | — | 0.000 | 0.889 |
| country | 8 | 2 | 0 | 5 | 1.000 | 0.250 | 0.875 |
| postalCode | 2 | 1 | 0 | 0 | 1.000 | 0.500 | 0.500 |

Latence p95 0.31 ms sur 620 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

## Revue Astra B (33 annonces)

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 20 | 2 | 0 | 18 | 1.000 | 0.100 | 1.000 |
| model | 20 | 2 | 0 | 18 | 1.000 | 0.100 | 1.000 |
| registration | 3 | 3 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| mileage | 7 | 1 | 0 | 6 | 1.000 | 0.143 | 1.000 |
| price | 8 | 4 | 0 | 4 | 1.000 | 0.500 | 1.000 |
| fuel | 9 | 0 | 0 | 9 | — | 0.000 | 1.000 |
| gearbox | 6 | 2 | 0 | 4 | 1.000 | 0.333 | 1.000 |
| powerKw | 6 | 0 | 0 | 6 | — | 0.000 | 1.000 |
| body | 8 | 0 | 0 | 5 | — | 0.000 | 0.625 |
| country | 3 | 1 | 0 | 2 | 1.000 | 0.333 | 1.000 |
| postalCode | 2 | 2 | 0 | 0 | 1.000 | 1.000 | 1.000 |

Latence p95 0.25 ms sur 660 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.

## Revue Astra C (30 annonces)

| Champ | Annotées | Déclarées exactes | Déclarées fausses | Suggestions correctes en plus | Précision déclarée | Couverture déclarée | Couverture avec suggestions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 15 | 0 | 0 | 15 | — | 0.000 | 1.000 |
| model | 15 | 0 | 0 | 15 | — | 0.000 | 1.000 |
| registration | 3 | 3 | 0 | 0 | 1.000 | 1.000 | 1.000 |
| mileage | 2 | 0 | 0 | 2 | — | 0.000 | 1.000 |
| price | 12 | 2 | 0 | 10 | 1.000 | 0.167 | 1.000 |
| fuel | 7 | 0 | 0 | 7 | — | 0.000 | 1.000 |
| gearbox | 4 | 3 | 0 | 1 | 1.000 | 0.750 | 1.000 |
| powerKw | 1 | 0 | 0 | 1 | — | 0.000 | 1.000 |
| body | 7 | 0 | 0 | 7 | — | 0.000 | 1.000 |
| country | 4 | 3 | 0 | 1 | 1.000 | 0.750 | 1.000 |
| postalCode | 2 | 2 | 0 | 0 | 1.000 | 1.000 | 1.000 |

Latence p95 0.24 ms sur 600 analyses. Extraits incohérents : 0.

Aucune déclaration fausse.
