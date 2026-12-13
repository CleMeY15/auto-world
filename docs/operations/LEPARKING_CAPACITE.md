# Capacité Le Parking · décision avant montée en charge

## Décision pour le pilote

Le propriétaire fixe le premier palier à **2 000 000 annonces actives**, France puis Europe par ordre de priorité. L'accord couvre tous les pays. Le 7 décembre, il fixe aussi une base entière à jour tous les quatre jours et un débit d'environ 2 à 2,5 requêtes/s au maximum. À 22,8 cartes ordinaires par page, un passage représente environ 87 720 pages utiles. Le limiteur partagé démarre à 0,4 requête/s et monte jusqu'à 2,0 par défaut avec huit flux. Le service refuse un plafond supérieur à 2,5. Un passage dure au moins 12,2 h à 2,0 requêtes/s (9,7 h à 2,5), en pratique 12 à 15 h avec la rampe, la latence et les sondes. Le passage suivant commence au plus tôt 96 h après le début du précédent. Dans l'intervalle, seules les relectures de tête quotidiennes continuent, sur un flux, à 0,2 requête/s au plus par défaut. Mesurer la durée du passage, le nombre de feuilles et la progression distincte avant toute hausse.

## Disque sur 90 jours

La [mesure TASK-0204 du 7 décembre](https://github.com/CleMeY15/auto-world/blob/aa45d24e44c362c6ee3fad17c029c5c774d1e00b/docs/validation/TASK-0204.md) compte 799 988 offres, dont 779 523 avec photo admise. La collecte s'est arrêtée le 4 décembre sur `quota_exceeded`. La relation `observation` occupait 618 Mio. Le profil de projection prend une photo par annonce équipée. Les essais à seize photos ne dimensionnent pas ce palier.

À densité constante, 618 Mio × 2 000 000 / 799 988 donnent **1,51 Gio** pour une première observation par annonce. Le tableau suppose un stock constant et 22,5 passages en 90 jours, dont le premier intégral. Pour un taux de changement par visite `t`, le multiplicateur est `1 + 21,5 × t`.

| Taux de changement | Observations à 2 M | Observations à 16 M |
| ---: | ---: | ---: |
| 0 % | 1,51 Gio | 12,07 Gio |
| 5 % | 3,13 Gio | 25,05 Gio |
| 10 % | 4,75 Gio | 38,02 Gio |
| 20 % | 8,00 Gio | 63,97 Gio |
| Écriture à chaque visite | 33,95 Gio | 271,59 Gio |

Au premier palier, les hypothèses antérieures de 0,12 Go pour les listings, 1 Go pour la projection et 1,7 Go de corps gzip par passage à 0,8 M donnent environ 0,30 Go, 2,50 Go et 4,25 Go par passage. Un passage dure 12 à 15 h : la rétention de trois jours garde donc le passage entier, têtes en plus (section suivante). Compter aussi 2,15 à 2,42 M de reçus SQL par trimestre, têtes comprises (0,75–1,57 Go à 350–650 octets supposés), et 6 M de clés mensuelles sur trois mois pleins (0,39–0,60 Go à 65–100 octets). Ajouter l'index de rejeu 009, les états, les reçus sur disque, les inodes, le WAL, le bloat, les temporaires de refresh et la sauvegarde. Ces extrapolations excluent la croissance liée aux nouvelles identités et aux remises en circulation. Relever les tailles et les vitesses réelles avant chaque hausse. Le budget de base de 72 Gio et la réserve de 40 Gio peuvent arrêter le cycle.

## Requêtes, archive, reçus et WAL

Hypothèses : 22,5 passages en 90 jours (un tous les quatre jours), stock constant de 2 M, 87 720 pages utiles par passage. Les sondes de découpage s'y ajoutent, sans mesure à ce jour. `L` désigne le nombre de feuilles terminées, donc de têtes par jour. Le seuil de découpage de 1 800 cartes impose `L ≥ 1 112` ; la valeur réelle se lit dans `sweep_segment` après le premier passage. Le tableau retient 2 000 à 5 000 feuilles. À 0,2 requête/s, le flux de têtes peut lire jusqu'à 17 280 pages par jour.

| Poste | Par passage | Sur 90 jours |
| --- | ---: | ---: |
| Pages utiles | 87 720 | 1,97 M |
| Têtes (`L` par jour) | 8 000–20 000 entre deux passages | 0,18–0,45 M |
| Reçus SQL `page` (350–650 octets) | 0,03–0,07 Go avec les têtes | 0,75–1,57 Go pour 2,15–2,42 M lignes |
| WAL des mises à jour de `listing` (1 474 octets par offre mesurés) | 2,95 Go | 66 Go écrits puis recyclés |

L'ancienne boucle sans échéance enchaînait un passage toutes les 12 à 15 h, soit environ 145 à 170 passages et 12,7 à 14,9 M pages en 90 jours. Elle dépassait donc les hypothèses de cette étude.

**Archive.** Un corps gzip pèse environ 48,4 Ko : 1,7 Go pour 35 088 pages au palier de 0,8 M. Un passage complet produit ainsi 4,25 Go de corps en 12 à 15 h. Avec une rétention de trois jours, il reste entier dans l'archive pendant environ trois jours, plus les têtes : 0,29 à 0,73 Go pour trois jours de têtes. Prévoir un pic de 4,5 à 5,0 Go, puis 0,3 à 0,7 Go avant le passage suivant. Chaque réponse produit un corps, dédupliqué par SHA-256, et un reçu JSON. Le pic atteint environ 0,19 à 0,21 M inodes.

**WAL.** Le banc `benchmark-migration-009.sh` mesure le WAL d'un passage simulé sur la copie synthétique décrite plus bas. Chaque offre reçoit deux mises à jour de `listing` et chaque lot de 23 cartes reçoit un reçu `page`. Résultat : 1 124 Mo pour 800 000 offres en 56,6 s, soit 1 474 octets par offre, avec `checkpoint_timeout=5min`, `max_wal_size=1GB` et `full_page_writes=on`. Au palier de 2 M, cela donne environ 2,95 Go par passage, soit 0,20 à 0,25 Go/h pendant 12 à 15 h. Sur le banc, `listing` passe de 109 à 230 Mio après un passage : l'index de `last_seen` empêche les mises à jour HOT. L'autovacuum doit récupérer ces versions entre deux passages, et le pilote surveille `n_dead_tup` de `listing`. Le WAL d'un passage réel y ajoute les observations nouvelles ou modifiées (taux `t`), les clés mensuelles du premier passage du mois et les rafraîchissements horaires des projections. Ces derniers existent déjà sans cette tâche. Le pic d'écriture se concentre sur les 12 à 15 h du passage. PostgreSQL recycle les segments au-delà de `max_wal_size` sauf archivage ou slot de réplication. Relever `pg_stat_wal` avant et après le premier passage réel.

## Migration 009

Mesure du 8 décembre 2026, banc `PG_TEST_IMAGE=97fb53376be3 bash benchmark-migration-009.sh` : PostgreSQL 17.12 jetable, réseau désactivé, un CPU, 768 Mio. Copie synthétique de 800 000 offres. `observation` y occupe 623 034 368 octets, index compris (594 Mio, contre 618 Mio relevés en production le 7 décembre) ; `listing` 109 Mio.

| Étape de 009.up | Durée | Verrou tenu jusqu'au COMMIT |
| --- | ---: | --- |
| Compteur `quota_usage` initialisé depuis 800 000 clés | 85–102 ms | SHARE ROW EXCLUSIVE sur `monthly_quota` |
| Index `observation_listing_history` (38 Mio) | 1,35–1,45 s | SHARE sur `observation` |
| Ajout des colonnes de `listing` | < 1 ms | ACCESS EXCLUSIVE sur `listing` |
| Index `listing_active_age` (5,3 Mio) | 316–357 ms | ACCESS EXCLUSIVE sur `listing` |
| Vues, droits et COMMIT | < 20 ms | — |
| Total mural, deux exécutions | 1,88–2,04 s | — |

Sur ce banc, le verrou ACCESS EXCLUSIVE sur `listing` dure moins d'une demi-seconde, de l'ajout des colonnes jusqu'au COMMIT. Le verrou SHARE sur `observation` dure moins de deux secondes. Une session qui retient une table en production peut allonger l'attente, et le cache du banc diffère de la production. `lock_timeout` borne cette attente à 10 s ; un dépassement annule toute la migration.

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
