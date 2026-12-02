# Rapport d'évaluation — @auto-world/listing-parser

Généré par `pnpm --filter @auto-world/listing-parser eval` (linux/x64). Référence d'âge : décembre 2026.

Corpus : 64 annonces rédigées pour l'évaluation (fr 32, de 18, en 14), marques et modèles fictifs, aucune annonce réelle.

Précision = valeurs exactes / valeurs extraites. Couverture = valeurs exactes / valeurs annotées. Une abstention n'est jamais comptée comme une erreur de précision.

| Champ | Annotées | Extraites | Exactes | Fausses | Abstentions | Précision | Couverture |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| make | 60 | 60 | 60 | 0 | 0 | 1.000 | 1.000 |
| model | 60 | 60 | 60 | 0 | 0 | 1.000 | 1.000 |
| registration | 60 | 59 | 59 | 0 | 1 | 1.000 | 0.983 |
| mileage | 58 | 57 | 57 | 0 | 1 | 1.000 | 0.983 |
| price | 59 | 56 | 56 | 0 | 3 | 1.000 | 0.949 |
| fuel | 60 | 60 | 60 | 0 | 0 | 1.000 | 1.000 |
| gearbox | 42 | 41 | 41 | 0 | 1 | 1.000 | 0.976 |
| powerKw | 23 | 23 | 23 | 0 | 0 | 1.000 | 1.000 |
| body | 20 | 20 | 20 | 0 | 0 | 1.000 | 1.000 |
| country | 13 | 12 | 12 | 0 | 1 | 1.000 | 0.923 |
| postalCode | 4 | 4 | 4 | 0 | 0 | 1.000 | 1.000 |

Seuil de précision par champ : 0.95. Champs sous le seuil : aucun.

Contrôles « À vérifier » attendus et absents : 0. Extraits justificatifs incohérents : 0.

Latence de l'analyse (Node v22.23.2, 1280 analyses) : p50 0.21 ms, p95 0.35 ms, max 1.09 ms. Budget p95 : 50 ms.

## Écarts

Aucune valeur fausse.

## Pièges couverts

`ai_instruction`, `ambiguous_day_month`, `annual_allowance`, `bare_dollar`, `battery_capacity`, `bi_fuel`, `build_year_vs_registration`, `charging_power`, `chf`, `comparison_with_other_make`, `consumption_per_100km`, `contradictory_fuel`, `contradictory_mileage`, `currency_before_amount`, `currency_code_before`, `dash_cents`, `dealer_fees`, `distance_km`, `electric_equipment`, `emoji`, `euro_symbol_before`, `ev_range`, `fiscal_horsepower`, `foreign_location`, `four_digit_postcode`, `full_width_digits`, `high_annual_mileage`, `import_origin_country`, `inspection_date`, `inspection_year`, `iso_date`, `km_label`, `korean_ten_thousand_won`, `krw`, `label_without_unit`, `leasing_only`, `list_price`, `low_annual_mileage`, `maintenance_mileage`, `maintenance_number_without_unit`, `markdown_strikethrough`, `markup_injection`, `miles`, `model_year_vs_registration`, `month_name`, `monthly_price_only`, `negated_fuel`, `no_break_spaces`, `no_listing_content`, `numeric_date`, `other_vehicle_mileage`, `other_year`, `pipe_separators`, `power_mismatch`, `price_excluding_tax`, `price_in_thousands_shorthand`, `price_without_amount`, `promotional`, `registration_in_destination`, `repair_cost`, `service_year`, `speed_kmh`, `struck_price`, `swiss_number_format`, `swiss_terms`, `title_year_differs`, `trade_price`, `two_vehicles`, `unknown_make`, `warranty_mileage`, `was_now_price`, `year_outside_model_range`, `zero_deposit_amount`, `zero_width_characters`
