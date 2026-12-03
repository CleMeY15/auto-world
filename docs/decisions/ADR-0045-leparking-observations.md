# ADR-0045 — Provenance et lecture Le Parking

Proposé pour TASK-0211. Le connecteur possède le schéma PostgreSQL `aw_leparking`. La seule interface de lecture destinée au futur catalogue est `catalogue`, une ligne par couple source et identifiant. Le prix absent vaut NULL. La première et la dernière observation sont des dates de capture. À date identique, l’UUID de page départage les observations courantes. Une ancienne page rejouée conserve la version la plus récente.

Le reçu de capture identifie une réponse HTTP dans une exécution. Le hash identifie les octets et permet leur déduplication sur disque. Un rejeu réutilise les UUID du reçu. Une capture ultérieure du même corps constitue une nouvelle observation datée.

La transaction de page réserve les identifiants distincts du mois UTC d’import sous verrou avant d’écrire les observations et l’état courant. Une annonce déjà comptée ce mois peut être actualisée au plafond. L’excédent refuse toute la page, tout en conservant sa preuve HTTP. Les absences ne déclenchent aucune suppression. Le rollback retire les objets dans l’ordre inverse des dépendances.

Le registre décrit la source par `full_reconciliation` : les pages sont des observations de catalogue, sans flux de tombstones. Une absence, même lors d’une collecte achevée, conserve la ligne existante. Le budget du lot compte chaque identifiant une seule fois entre toutes les recherches.

## TASK-0212 — contrat de réaffichage

La vue conserve l’identité et les dates de capture 001 et expose les colonnes
nullable de 002. `country_code` donne le code ISO2 en majuscules, `country_name`
le libellé et `region` la région. La carte prévaut sur le Vehicle pour prix EUR,
kilométrage, année et pays. `anomalies` compte les conflits et JSON invalides
de l’observation. Les dates de publication ont le type date. `photos` est une
liste d’URL HTTPS cloud.leparking.fr ou img.leparking.fr, NULL si inconnue.
Le bouton acheteur utilise `original_url` (route publique /tools/ dérivée de
l’identifiant si absente). `detail_url` ouvre la fiche Le Parking et
`seller_site` est un libellé de domaine. Le collecteur ne suit aucun de ces
liens. `seller_type` reste NULL ; aucune visite des fiches détail ou des vendeurs.
L’affichage doit échapper tout texte tiers et respecter les NULL.

## TASK-0214 — identité d’une tranche et reprise du plan

La migration 003 identifie une tranche par mois UTC, marque, pays, bornes du
millésime et identifiant modèle. Les NULL participent à l’unicité. Un parent
annuel conserve son curseur 002. Lors du découpage, `split_expected` garde le
compte du parent à la sonde, `model_sum` la somme des facettes. Une somme
positive transfère la collecte aux enfants. Une somme nulle conserve le parent
collectable. Un enfant au-dessus du seuil porte `capped=true`. Le site peut
limiter sa pagination même si son compte évolue ensuite.

Le plan mensuel fige dans `brand_plan` le compte de la marque, ses pays et ses
bornes. `country_plan` valide les feuilles d’un pays et son coût en sondes
dans leur transaction commune. Une reprise conserve le seuil des pays validés.
Pour les pays 002 existants, seules les années seules plafonnées demandent une
nouvelle sonde. Le rollback supprime enfants et tables de planification, puis
rend aux parents leur identité et leur curseur 002. Les admissions et le quota
restent attachés aux identifiants des annonces.
