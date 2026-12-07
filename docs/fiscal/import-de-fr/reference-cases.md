# Allemagne → France · Cas de référence pour la revue fiscale

## Dossier commun à chaque ligne

Les entrées sont des pièces **fictives**. Les montants attendus se calculent à la main. Chaque variante remplace uniquement les champs qu’elle nomme. La vente, l’enlèvement en Allemagne, la demande directe de quitus et la délivrance du premier titre permanent français sont supposés le **02/12/2026**. Aucun CPI. Le titre allemand et le COC concordent sur le VIN. Première mise en service et première immatriculation mondiale en Allemagne le **02/12/2025**, réception UE complète, essence, WLTP **102 g/km**, masse G **1 499 kg**, puissance française **5 CV**, puissance moteur supérieure à 7,2 kW. Le particulier achète à un particulier, avec **25 000 km** au compteur à la livraison. Aucun droit personnel particulier. Domicile Rhône (69). Le véhicule est transporté sur plateau pour le compte de l’acheteur.

| Postes communs en euros | Calcul par dossier |
| --- | --- |
| Débours au vendeur | Prix payé tenu à part. Seule la ligne « Neuf fiscal » nécessite un prix pour le calcul de la TVA additionnelle. |
| Douane et quitus | Douane 0 (trajet UE ordinaire), quitus 0 (téléprocédure directe dans le 69 ou le 06). |
| Conformité, CT, transit | COC fourni, sauf réception hors UE précisée ci-dessous. Pas de nouvel achat de CT sur ces VP de moins de quatre ans. Le cas NEDC ancien fournit un PV allemand valable de moins de six mois sans contre-visite. Aucun WW, aucune plaque export demandée. |
| Certificat | Y2 hors champ. Y4 = 11 et Y5 = 2,76 pour le définitif expédié. Y1 dans le Rhône = 5 × 43 = 215, dans les Alpes-Maritimes = 5 × 60 = 300. Tous les véhicules ont moins de dix ans. |
| Inconnu dans **chaque** cas | Transport et frais commerciaux associés sans devis. Prix du plateau exclu du sous-total. Aucun total de l’achat rendu en France. |

Les cellules CO₂ et masse forment ensemble Y3. La dernière colonne additionne **TVA FR calculée + formalités publiques calculées + Y1 + CO₂ + masse + Y4 + Y5**. Les sommes déjà payées au vendeur et les éventuels remboursements en sont exclus. « NC » exclut uniquement le poste indiqué. Les taux, tarifs et limites proviennent des extraits suivants :

- TVA, douane, quitus, RTI, CT et Y4/Y5 : [lot 1, lignes par poste](vat-and-formalities.md). La base fictive de 15 000 € reprend le prix « 15 000 € HT » de l’exemple du [BOI-TVA-SECT-70-20, version du 01/07/2026](https://bofip.impots.gouv.fr/bofip/690-PGP.html/identifiant=BOI-TVA-SECT-70-20-20260701). Le taux français appliqué ici vient du CGI 278 cité au lot 1.
- Y1 : [tarifs, énergie et arrondi de TASK-0210](../registration-fr-sources.md) et [exemples régionaux à 5 CV](../registration-fr-reference-cases.md). Y1 électrique à plein tarif en région sans modulation applicable.
- CO₂, masse, décote et plafond : [lot 2, tableaux L. 421-62 à 64, L. 421-75 et L. 421-7-2, droits du particulier](malus.md). Lire la ligne WLTP des g/km, la tranche marginale de kg et le nombre de mois révolus ou entamés. Les dates, caractéristiques et prix sont des entrées de scénario, les autres nombres résultent des opérations affichées.

## Débours publics attendus

| Cas et entrées particulières | TVA FR | Y1 | CO₂ après décote | Masse après plafond | Autres formalités calculées | Sous-total calculé (€), hors transport |
| --- | ---: | ---: | --- | --- | ---: | ---: |
| Particulier allemand, dossier commun | 0 | 215 | 0 (102 g) | 0 (≤ 1 599 kg) | 0 | 228,76 |
| Revendeur, facture « Gebrauchtgegenstände/Sonderregelung » | 0 (marge) | 215 | 0 | 0 | 0 | 228,76 |
| Professionnel, facture au régime normal, enlèvement en Allemagne, domicile 06 | 0 (TVA comprise au prix vendeur) | 300 | 0 | 0 | 0 | 313,76 |
| Neuf fiscal, première mise en service et immatriculation le 02/10/2026, 25 000 km, facture simple 15 000 € HT | 15 000 × 20 % = 3 000 | 215 | 0 | 0 (≤ 1 499 kg) | 0 | 3 228,76 |
| Exactement 6 000 km, âge douze mois | NC, égalité décisive CGI/F2991 | 215 | 0 | 0 | 0 | 228,76 |
| Six mois révolus, mise en service et première immatriculation le 02/06/2026, 25 000 km | NC, borne d’âge décisive | 215 | 0 | 0 | 0 | 228,76 |
| WLTP 113 g, G = 1 609 kg, âge douze mois | 0 | 215 | 50 × 0,88 = 44 | (1 609 − 1 599) × 10 × 0,88 = 88 | 0 | 360,76 |
| Réception UE NEDC, première immatriculation et mise en service le 01/01/2020, 110 g, CT valable | 0 | 215 | 83 mois et une fraction → 84, soit 50 × (1 − 48 %) = 26 | 0 (avant 2022) | 0 | 254,76 |
| Absence de réception UE établie, RTI cas général documentée, présentation au même jour, PV et 5 CV français confirmés | 0 | 215 | 4 000 × 0,88 = 3 520 | 0 | 86,90 (RTI) | 3 835,66 |
| Plafond commun, première immatriculation et mise en service le 02/01/2026, WLTP 192 g, G = 1 509 kg | 0 | 215 | 11 mois, 80 000 × 0,88 = 70 400 | 10 kg × 10 × 0,88 = 88, réduit à 70 400 − 70 400 = 0 | 0 | 70 628,76 |
| Énergie exclusivement électrique établie, domicile 06 | 0 | 300 | 0 (exonéré) | 0 (exonéré) | 0 | 313,76 |
| Famille, trois enfants à charge, cinq places, aucun remboursement dans les deux ans, 113 g et 1 609 kg | 0 | 215 | 44 avancés | 88 avancés | 0 | 360,76 à avancer |
| Méthode de mesure absente, 113 g sans preuve du cycle | 0 | 215 | NC, réception UE connue mais cycle non établi | 0 (sous le seuil même avant plafond) | 0 | 228,76 |
| Veille de bascule, première immatriculation et mise en service le 31/12/2025, WLTP 110 g | 0 | 215 | 0 (grille mars–décembre 2025) | 0 | 0 | 228,76 |
| Jour de bascule, première immatriculation et mise en service le 01/01/2026, WLTP 110 g | 0 | 215 | 11 mois et une fraction → 12, 100 × 0,88 = 88 | 0 | 0 | 316,76 |

| Titres successifs, même dossier commun | TVA FR | Y1 | CO₂ | Masse | Autres formalités | Sous-total calculé (€) |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| WW effectivement délivré et taxé avant le permanent, puis titre permanent le 02/12/2026 | 0 | 215 | 0 | 0 | 11 pour le WW en sus du Y4 du permanent. Fabrication des plaques inconnue sans devis | 239,76 |
| CPI ordinaire matérialisant le permanent le 02/12/2026, demande dans le Rhône, définitif identique ensuite expédié | 0 | 215 | 0 | 0 | 0 en sus du Y4 déjà dû au CPI et du Y5 du définitif | 228,76 |

Pour la famille, l’abattement ramène 113 − 3 × 20 à 53 g/km et 1 609 − 3 × 200 à 1 009 kg. Les deux assiettes donnent zéro au barème 2025. Remboursement ultérieur sur demande justifiée : 44 + 88 = **132 €**. Le débours public net après remboursement serait 228,76 €. [Lot 2, L. 421-70, 81 et 88](malus.md)

Pour une mutation ultérieure entre particuliers en France, le même véhicule déjà immatriculé comme VP en France sort du corridor. Le [cas domestique de référence](../registration-fr-reference-cases.md) exclut Y3 pour cette mutation ordinaire. Le prix d’un passage antérieur par le corridor ne se reporte pas sur ce certificat.
