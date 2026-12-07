# Capacité Le Parking · décision avant montée en charge

## Décision pour le pilote

Commencer à 0,4 requête/s globalement et autoriser une montée jusqu'à **2,8 requêtes/s, huit flux**. À 22,8 cartes par page, 16 M de cartes nécessitent environ 702 000 pages utiles. Pour 700 000 à 800 000 pages en 96 h, il faut 7 292 à 8 333 pages/h, soit 2,03 à 2,32 pages utiles/s. La gigue du limiteur ramène 2,8 à environ 2,69 départs/s (9 692/h). À la borne haute, il reste environ 130 000 départs pour les sondes, les têtes et les reprises. Avec 2,3 s par flux, huit flux produiraient théoriquement 3,48 requêtes/s avant limitation, parsing et écritures. Ces calculs dimensionnent une cible. Seul un cycle réel réconcilié pourra la qualifier. Un refus prime sur l'échéance.

## Disque sur 90 jours

Unités décimales (Go). Hypothèses : stock constant de 16 M, données moyennes du propriétaire pour 0,8 M multipliées par 20, 22,5 passages équivalents, premier passage intégral inclus. Le taux de changement est la fraction des annonces dont **au moins une valeur enregistrée** change entre deux lectures ; les changements en tête s'ajoutent. Le turnover et la réapparition de nouvelles identités peuvent augmenter les résultats. Les tailles brutes fournies pour l'archive correspondent à l'ancien chemin qui écrit déjà des gzip. Le calcul suppose des corps différents entre les passages, sans second gain de compression.

| Sur 90 jours | Observations | Listing + projection | Archive de corps au pic nominal | Sous-total |
| --- | ---: | ---: | ---: | ---: |
| Écriture à chaque visite, archive sans expiration | 279,0 | 22,4 | 765,0 | 1 066,4 |
| Écriture à chaque visite, ancienne expiration à 30 jours | 279,0 | 22,4 | 255,0 | 556,4 |
| Changement 0 %, archive 3 jours | 12,4 | 22,4 | 25,5 | 60,3 |
| Changement 5 %, archive 3 jours | 25,7 | 22,4 | 25,5 | 73,6 |
| Changement 10 %, archive 3 jours | 39,1 | 22,4 | 25,5 | 87,0 |
| Changement 20 %, archive 3 jours | 65,7 | 22,4 | 25,5 | 113,6 |

Calcul : observation initiale 0,62 × 20 = 12,4 Go ; historique sélectif = 12,4 × (1 + 21,5 × taux). Listing 0,12 × 20 = 2,4 Go, projection 1 × 20 = 20 Go. Archive 1,7 × 20 = 34 Go par passage, soit 8,5 Go/jour. La granularité horaire ajoute moins de deux heures à la durée minimale. L’index 008 par identifiant sur les observations, les UUID de capture et de partition ajoutés à listing, tables de travail, inodes, alignement, bloat, WAL, fichiers temporaires et sauvegardes sont **en plus**.

Budgeter aussi 15,8 à 18 M de reçus SQL sur 90 jours (hors sondes et têtes). À 350–650 octets supposés par ligne indexée, cela représente 5,5–11,7 Go. Pour trois mois de quota, 48 M de clés à 65–100 octets supposés représentent 3,1–4,8 Go (jusqu'à quatre mois calendaires entamés). À 0,53–0,60 M pages sur trois jours, le seul bloc de 4 Kio de chaque reçu JSON ajoute environ 2,2–2,5 Go, plus les arrondis des corps et fichiers de découverte. Mesurer ces ordres de grandeur par pg_total_relation_size, du et df -i dès le premier palier. Pour 10 % de changements, le sous-total SQL de 61,5 Go devient **environ 70–78 Go avant bloat et WAL**. À 10 %, environ 50 M d'observations porteraient également le nouvel index de rejeu ; à 40–60 octets supposés par entrée, ajouter 2–3 Go. Les colonnes de suivi sur 16 M de listings ajoutent de l'ordre de 0,8 Go avant alignement. Avec ces deux postes, prévoir **73–82 Go de base** avant bloat et WAL. Les archives représentent environ 28 Go avec les reçus. Une sauvegarde locale simultanée et un refresh peuvent épuiser la réserve de 155 Go. La borne de 72 Gio de base et la réserve de 40 Gio doivent arrêter la collecte avant saturation, quitte à dépasser quatre jours. Une conservation illimitée de l'historique SQL exige un plan au-delà du trimestre.

## Banc du catalogue

[Recette reproductible](../../connectors/leparking/benchmark-sweep.sh) sur PostgreSQL 17.12 jetable, réseau désactivé, un CPU, 768 Mio, projection et index 004 réels. Données synthétiques stables, une observation et une photo par annonce, toutes éligibles et récentes. Le compte exhaustif quantifie un balayage de toutes les lignes éligibles et fraîches. Le compteur live borne sa sous-requête à 10 001 résultats et expire après 300 ms : il peut s’arrêter tôt sur un filtre fréquent, mais un filtre absent ou très sélectif peut nécessiter un parcours complet. Le coût d'écriture sur données mouvantes peut être supérieur : même un simple last_seen modifie la projection et ses index. Le regroupement des facettes produit jusqu'à six valeurs candidates par ligne. Le second refresh est mesuré séparément.

| Volume | Nature | Refresh current | Refresh choices | Compte exhaustif | Taille current |
| ---: | --- | ---: | ---: | ---: | ---: |
| 2 M | Mesure locale | 87,90 s | 7,56 s | 1 174 ms | 1,517 Go |
| 5 M | Mesure locale | 194,31 s | 19,81 s | 2,705 s | 3,778 Go |
| 16 M | Extrapolation proportionnelle depuis les deux paliers | 622–703 s | 60–64 s | 8,65–9,39 s | 12,09–12,13 Go |

À 5 M, la base synthétique occupe 6,285 Go. La requête réelle du compteur, exécutée directement via parking_statement avec LIMIT 10001, a donné 10 001 en 8,2 ms sans filtre, 71 en 0,8 ms au prix exact de 59 999 € (21,0 ms au premier passage) et zéro en **2 032 ms** pour une couleur absente. La dernière lecture franchirait le timeout de 300 ms. Une mesure par cas après refresh ne fournit pas un p95. Le banc de 5 M a atteint la limite temporelle de son exécution après les deux refresh et avant la fin des comptes. Les trois comptes ont été rejoués dans le même conteneur jetable vérifié, puis le volume a été supprimé. Pour 16 M, le temps du lot conduit à extrapoler les deux paliers mesurés. Refaire le palier complet, avec mutations concurrentes et volumes réels, avant de dimensionner la production.

Reproduction depuis connectors/leparking, venv activé : `PG_TEST_IMAGE=97fb53376be3 bash benchmark-sweep.sh 5000000` (les arguments 2000000 et 16000000 sont aussi acceptés).

Au palier 2 M, la base synthétique entière après refresh occupait 2 525 320 883 octets. Les largeurs et index des annonces réelles expliquent l'usage des tailles transmises par le propriétaire dans les budgets ci-dessus. L'[ancien banc à 1 M](../validation/TASK-0213-catalogue.md) mesurait déjà 30,9 s de rafraîchissement concurrent des deux vues sur données stables. Un modèle linéaire ne prévoit ni débordement des tris ni concurrence, contention d'E/S ou réplication. Distinguer durée CPU, durée murale et charge des lectures acheteur lors de la qualification suivante.

## Paliers de décision

| Avant le palier | Décision |
| --- | --- |
| Départ à 0,8 M | Relever latences de refresh, WAL/heure, tailles et inodes, erreurs HTTP et interruptions SQL. Établir le taux de changement réel et la croissance des identités uniques. Vérifier la marge disque sur chaque volume. |
| 2 M | Le coût d’un balayage exhaustif dépasse déjà 300 ms. Qualifier le compteur borné avec filtres fréquents, rares et absents. Préparer les totaux généraux et les facettes fréquentes à partir d'une projection dédiée avec suivi de fraîcheur. Pour les combinaisons sélectives, mesurer le plan réel et la sélectivité avant d'ajouter un index. Garder l'état de résultat indisponible sur timeout. |
| 5 M | Qualifier simultanément ingestion, lecteur et refresh horaire sur réplique jetable. Tester séparément 2–4 CPU et 2–4 Gio comme hypothèses, mesurer CPU, I/O, cache, WAL, autovacuum, bloat et temporaires. Essayer une projection incrémentale par identifiant avec réconciliation périodique, compteurs de facettes gérant changements, retraits et expiration. Comparer les résultats au snapshot complet. |
| 16 M | L'extrapolation du seul current franchit le statement_timeout actuel de 10 min. Conditionner la montée à une projection incrémentale ou à une solution mesurée sous charge respectant les budgets. Évaluer le moteur de recherche prévu par la roadmap pour filtres/texte/agrégations. PostgreSQL reste la référence. Prévoir partitionnement temporel des observations et des reçus, maintenance et rétention de l'historique. Valider sauvegarde, restauration et réserve avec un trimestre de changement réel. |

Aucun changement de moteur, de ressources du conteneur, d'index de recherche ou de stratégie de refresh dans TASK-0222.

Contrôle local du traitement HTML le 7 décembre : lecture seule de 60 corps gzip conservés par le pilote, sans appel HTTP ni SQL, décompression, reconnaissance du contexte, parsing, nouvelle compression et écritures atomiques dans un répertoire temporaire supprimé. Résultat : 25 298 152 octets décompressés, 1 488 cartes, 6,334 s sur un flux (9,47 pages/s). Cette mesure exclut le transport, l'attente de politesse, PostgreSQL, les facettes de découverte et la contention multi-flux.
