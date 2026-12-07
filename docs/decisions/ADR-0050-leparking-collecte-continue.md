# ADR-0050 · Collecte continue du catalogue Le Parking

Proposée le 7 décembre 2026 pour TASK-0222. Décision source communiquée par le propriétaire ce jour : ADS4ALL autorise la lecture et la mise à jour de l'ensemble des annonces, tous pays. La cadence de quatre jours est l'objectif du propriétaire. La déclaration ne fixe pas de débit maximal. Les garanties d'arrêt d'[ADR-0043](ADR-0043-leboncoin-stop-condition.md) s'appliquent. L'activation en production appartient au pilote après revue et accord.

## Identité, quota et historique

L'identité et la provenance suivent [ADR-0045](ADR-0045-leparking-observations.md). Le plafond devient optionnel avec LEPARKING_MONTHLY_LIMIT. La migration 008 conserve chaque couple mois UTC × identifiant, initialise un compteur à partir des données existantes et le maintient sur les insertions réellement admises. La réservation, le contrôle éventuel, la capture SQL, l'historique et le curseur forment une transaction de page.

La comparaison porte sur les colonnes typées de Listing, NULL et tableaux compris. Un contenu identique avance last_seen et conserve la référence à la dernière observation porteuse de changement. Le SHA-256, l'heure et l'identité de chaque réponse restent dans page. Le dernier contenu retenu respecte l'ordre de capture, y compris au rejeu ancien.

## Couverture

Un cycle reconstruit son plan depuis la page générale, l'index public des marques et leurs facettes nationales. Il réutilise les bornes du dernier plan mensuel, comble les intervalles historiques et exploite les identifiants de modèle du référentiel TASK-0216. Les réponses aux filtres sont contrôlées avant admission. Les enfants partitionnent successivement selon les pays, les millésimes, les modèles et, en cas de saturation, les bornes inclusives de prix et de kilométrage exposées dans le formulaire. Chaque feuille possède une clé déterministe et un curseur persistant.

Les priorités nationales sont France, Belgique, Allemagne, Espagne, Italie, Suisse, Luxembourg, puis le reste. Une feuille déjà connue à moins de six heures de son échéance glissante de 96 h passe en premier, par date d’échéance. Le cycle suivant commence après clôture. Les premières pages triées par date sont aussi relues lorsqu'elles ont 24 h, avec au plus un quart des flux (au moins un) réservés à ces passes pendant le balayage. Le lecteur de tête peut reprendre les feuilles du cycle précédent pendant la reconstruction.

Une feuille terminée exige une pagination reconnue et un compte distinct de cartes ordinaires égal au total annoncé. Une carte sponsorisée peut renseigner une annonce déjà vue dans une autre partition. Elle ne contribue pas au dénombrage des cartes ordinaires. Un désaccord provoque une nouvelle tentative avec un seuil de découpage abaissé puis un écart explicite. La clôture vérifie les sommes des enfants, le total des marques et le nombre d'identités distinctes au niveau du site. Ces contrôles conservateurs peuvent lever une alerte sur un catalogue qui a évolué entre deux sondes. Des compteurs HTTP et des pages triées par date ne constituent pas un instantané transactionnel du partenaire.

## Retrait et diffusion

À la clôture, seuls les identifiants absents depuis le début du cycle et rattachés à une feuille entièrement parcourue reçoivent une absence. Un cycle mondial réconcilié couvre aussi les identités historiques sans rattachement ou dont la partition a changé. Deux numéros de cycle consécutifs avec cette preuve marquent withdrawn_at. Une apparition en tête, ordinaire ou sponsorisée, annule l'absence. Une absence dans une feuille incomplète ne suffit pas. La ligne et son historique restent en base. La vue catalogue exclut le retrait, puis le rafraîchissement horaire le répercute sur le lecteur.

Fenêtre d'affichage proposée au propriétaire : huit jours. Le paramètre LEPARKING_DISPLAY_DAYS du lecteur raccourcit la permission évaluée selon [ADR-0046](ADR-0046-private-catalog-leparking.md). La durée contractuelle autorisée reste sa borne supérieure.

## Charge, stockage et exploitation

Pour 800 000 pages en 96 h, le minimum théorique vaut 2,315 pages/s. La proposition de 2,8 requêtes/s pour huit flux réserve de la capacité à la planification, aux têtes, à la gigue et aux reprises. La cadence initiale est de 0,4 requête/s pour l'ensemble. Chaque minute saine permet +25 % jusqu'au plafond configuré. Un 429, un 503 ou une dégradation de latence réduit la cadence de tous les flux. Retry-After est respecté ou entraîne l'arrêt. Un défi, un 403, une réponse inattendue ou trois refus transitoires en cinq minutes arrêtent le service. Un seul User-Agent déclaré, aucune redirection, session navigateur, transmission de cookie ou utilisation de proxy.

Les réponses gzip et leurs reçus privés sont groupés par heure UTC. La durée proposée est de trois jours. Les contrôles périodiques purgent les lots expirés et arrêtent le collecteur sur le seuil de réserve disque ou le budget de la base. La rétention des observations SQL sur changement et le marquage des retraits préservent l'historique. La croissance dépend encore du taux de changement et des arrivées. Voir [l'étude de capacité](../operations/LEPARKING_CAPACITE.md) et la [procédure](../../connectors/leparking/README.md#collecte-continue).
