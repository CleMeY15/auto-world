# Collecte privée Le Parking

Depuis ce dossier, utiliser Python 3.11+ dans un environnement virtuel et installer `python -m pip install -r requirements.txt`. La CLI emploie la révision du registre présente dans le même checkout. Le propriétaire a communiqué le 7 décembre 2026 l’autorisation ADS4ALL de collecter et de mettre à jour tout le catalogue. Le plafond de 800 000 du pilote du 2 décembre devient optionnel. Le propriétaire n’a transmis aucune pièce contractuelle. La révision initiale porte le statut juridique `licensed_partner`. L’exécution manuelle du pilote est distincte de l’activation d’un service en production.

## Préparation par le pilote après revue

Préparer les services libpq et leur authentification dans des fichiers privés hors dépôt. Le rôle de migration doit pouvoir créer le schéma dans la base choisie. Appliquer avec arrêt sur erreur.

```sh
psql "service=aw_migration" -X -v ON_ERROR_STOP=1 -f migrations/001.up.sql
```

Le pilote crée les rôles puis accorde les privilèges suivants, en adaptant les noms locaux. Le propriétaire du schéma garde le DDL. Les droits de connexion à la base relèvent de l’administrateur.

```sql
GRANT USAGE ON SCHEMA aw_leparking TO aw_leparking_writer, aw_leparking_reader;
GRANT SELECT, INSERT ON aw_leparking.run, aw_leparking.page, aw_leparking.observation,
  aw_leparking.listing, aw_leparking.monthly_quota TO aw_leparking_writer;
GRANT UPDATE (status) ON aw_leparking.run TO aw_leparking_writer;
GRANT UPDATE (first_seen,last_seen,page_id) ON aw_leparking.listing TO aw_leparking_writer;
GRANT SELECT ON aw_leparking.catalogue TO aw_leparking_reader;
```

Une fois les rôles et les droits ci-dessus en place, appliquer 002 pour accorder au rédacteur ses droits sur les segments et les colonnes enrichies. Si 002 a déjà été appliquée avant la création des rôles, la rejouer après leur création.

```sh
psql "service=aw_migration" -X -v ON_ERROR_STOP=1 -f migrations/002.up.sql
```

Pour la version TASK-0214, appliquer ensuite 003.

```sh
psql "service=aw_migration" -X -v ON_ERROR_STOP=1 -f migrations/003.up.sql
```

## Première exécution

`PGSERVICEFILE` désigne le fichier libpq. Choisir un répertoire d’archive dédié, privé et hors de tout checkout. Répéter `--url` pour couvrir plusieurs recherches marque/modèle. Pour qualifier la pagination, commencer avec une limite supérieure au nombre de cartes de la première page et vérifier que la page 2 est reconnue avant de lancer le lot de 5 000.

```sh
python cli.py --service aw_leparking_writer status
python cli.py --service aw_leparking_writer collect --archive "$ARCHIVE" \
  --url https://www.leparking.fr/voiture-occasion/renault-clio.html --max-listings 30
python cli.py --service aw_leparking_writer collect --archive "$ARCHIVE" \
  --url https://www.leparking.fr/voiture-occasion/renault-clio.html --max-listings 5000
python cli.py --service aw_leparking_writer import-archive --archive "$ARCHIVE" --run "$RUN_ID"
```

Chaque réponse devient un gzip SHA-256 et un reçu JSON privé avec UUID, méthode, URL de requête, page logique, date UTC, budget restant et identifiant d’exécution. Le mode du répertoire est 0700, celui des fichiers 0600. Les corps identiques partagent un fichier. Le nettoyage au début de `collect` applique `--retention-days` (30 par défaut). En cas d’arrêt prolongé, le pilote doit gérer l’expiration hors ligne. La base conserve les empreintes après expiration des corps.

La collecte attend `--delay` secondes (1,5 par défaut, minimum 1) plus 0 à 0,5 s de gigue avant chaque requête. Le verrou PostgreSQL de session limite à une commande d’écriture par base. Chaque tentative expire après 30 s. Les interruptions de transfert, erreurs de connexion, délais dépassés et réponses 5xx sans défi donnent au plus deux reprises. Une erreur TLS ou un défi interrompt immédiatement les tentatives. Une tentative sans réponse HTTP utilise le statut 0 dans la table page et précise `transport_error` dans le reçu. Les redirections sont arrêtées. Les liens de détail servent à l’identité et à la provenance. Seuls les résultats et le formulaire public de pagination sont sollicités. Le collecteur lit les champs de `#fullreload` avant le nettoyage du HTML. Dans la capture locale, `ajax` et `tab` sont vides et les scripts contiennent deux déclarations JSON littérales, `var context` et `var tabs`. Hypothèse hors ligne : le POST conserve ces objets et remplace `cur_page` dans le contexte et l’onglet actif. Le collecteur préserve les autres champs et s’arrête si les données nécessaires manquent. La réponse réelle au POST reste à qualifier.

Chaque recherche est limitée à `--max-pages` (500 par défaut). Le lien suivant doit avancer d’une page dans la même recherche. Une page suivante vide, de corps déjà vu ou sans identifiant nouveau arrête la recherche avec `repeated_page`. Le budget d’exécution porte sur au plus 5 000 identifiants distincts, toutes recherches confondues. Un numéro de page reçu différent du numéro demandé interrompt l’import de cette page.

`status` fournit le quota consommé du mois UTC et la dernière exécution. Le code de sortie 2 accompagne notamment `blocked`, `quota_exceeded`, `partial_pagination`, `repeated_page`, `page_limit_reached`, `tls_error`, `http_error`, `server_error` et `unrecognized_page`. Sur refus ou défi, suspendre les lots et examiner le reçu privé. Après un arrêt brutal, un run peut encore porter `running`. Le verrou de session se libère à la déconnexion. Rejouer les reçus de ce run pour récupérer les pages archivées. Les transactions sont atomiques par page. Les absences et les runs partiels conservent les annonces déjà vues.

Le texte affichable provient de tiers. Le lecteur de la vue doit l’échapper pour son contexte de sortie. L’archive peut contenir des informations absentes de la vue. Limiter sa lecture au rôle système de collecte.

## Vérification et rollback

Avec Ruff et mypy installés, exécuter `ruff check .`, `mypy --check-untyped-defs --ignore-missing-imports .`, `python -m unittest -v test_connector test_regressions` et `bash test-postgres.sh`. Le script crée un PostgreSQL 17 étiqueté, isolé du réseau, accessible par socket privé et supprimé à la sortie. `PG_TEST_IMAGE` permet de sélectionner une image 17 déjà présente.

Pour un retour arrière, arrêter le lancement des lots et de la commande `taxonomy`, conserver une sauvegarde si les observations doivent survivre et faire appliquer `migrations/001.down.sql` par le propriétaire. Cette opération détruit les tables du connecteur. La suppression des archives et des rôles relève du pilote.

## Pilote TASK-0212, base 001 existante

Depuis le checkout de la PR, dans `connectors/leparking`, indiquer dans
`MIGRATION_DSN` la connexion libpq du propriétaire du schéma de la base
`autoworld`. Les services writer et reader figurent déjà dans le fichier du pilote.

```sh
set -eu
. "$HOME/.local/share/aw-leparking/venv/bin/activate"
export PGSERVICEFILE="$HOME/.config/aw-leparking/pg_service.conf"
export PGPASSFILE="$HOME/.config/aw-leparking/pgpass"
ARCHIVE="$HOME/.local/share/aw-leparking/archive"
BATCH="$HOME/.local/share/aw-leparking/segments"
psql "${MIGRATION_DSN:?connexion du propriétaire requise}" -X -v ON_ERROR_STOP=1 -f migrations/002.up.sql
python cli.py --service aw_leparking_writer status
python cli.py --service aw_leparking_writer reenrich --archive "$ARCHIVE"
python cli.py --service aw_leparking_writer reenrich --archive "$ARCHIVE"
psql 'service=aw_leparking_reader' -X -c 'SELECT count(*), count(country_code), count(photos), count(original_url) FROM aw_leparking.catalogue'
python cli.py --service aw_leparking_writer status
python cli.py --service aw_leparking_writer plan --archive "$BATCH" --brand GMC --threshold 1900
python cli.py --service aw_leparking_writer collect-segments --archive "$BATCH" --max-listings 30
psql 'service=aw_leparking_writer' -X -c 'SELECT status,capped,count(*),sum(expected) FROM aw_leparking.segment GROUP BY status,capped ORDER BY status,capped'
```

Le deuxième réenrichissement doit afficher `updated` à zéro. Vérifier les 5 371
lignes courantes et le même quota avant et après. La commande accepte plusieurs
`--run UUID`. Elle prend les pages et empreintes des observations admises en
base, vérifie les gzip privés et met à jour les observations par page. Répéter
`--archive` pour chercher aussi dans les archives des lots segmentés.
`missing_bodies` compte les pages admises dont le corps manque dans tous
les dossiers fournis. Leurs observations sont conservées et le traitement continue.
Un gzip corrompu, une empreinte incohérente ou une observation introuvable
dans un corps présent arrête la commande.

002 conserve les droits de lecture sur la vue. Pour les deux rôles nommés du
pilote, la migration ajoute SELECT/INSERT et UPDATE des colonnes de suivi sur
segment, et UPDATE des seules colonnes de contenu réenrichies sur observation.
Pour des rôles renommés, adapter le bloc GRANT de 002.

La procédure de planification sur le schéma 003 figure ci-dessous.

Relancer `collect-segments` pour poursuivre. La page, les identifiants vus,
le statut et le dernier run sont validés dans la transaction d’admission.
Le budget compte les identifiants distincts du lot. Une page partiellement
admise est relue ; sa composition peut changer entre deux lectures. Les
segments terminés sont exclus pour le mois. Inspecter `capped`,
`partial_pagination` et `repeated_page` dans la table. Le plafond de 80
pages s’applique aussi aux comptes sous-estimés. Les reçus segmentés se
reprennent par le curseur en base. Les noms `segment-*.html` sont des clés
logiques de reçu, le réseau utilise exclusivement le POST public.

Pour revenir à 001, suspendre les lots, sauvegarder les enrichissements si
nécessaire puis appliquer `psql "$MIGRATION_DSN" -X -v ON_ERROR_STOP=1 -f migrations/002.down.sql`.
Le down efface les colonnes ajoutées et le suivi des segments. Il conserve les
observations, les valeurs 001 éventuellement complétées et le quota, puis rétablit
la vue 001 et son droit SELECT pour le lecteur nommé.

## Pilote TASK-0214 sur la base 002

Après revue, depuis `connectors/leparking`, avec `MIGRATION_DSN` renseignée
pour le propriétaire du schéma, suspendre les lots pendant le DDL. Les deux
premiers plans ci-dessous permettent un premier lot France avant d’engager
le coût des voisins. Relancer la même commande après interruption.

```sh
set -eu
. "$HOME/.local/share/aw-leparking/venv/bin/activate"
export PGSERVICEFILE="$HOME/.config/aw-leparking/pg_service.conf"
export PGPASSFILE="$HOME/.config/aw-leparking/pgpass"
BATCH="$HOME/.local/share/aw-leparking/segments"
psql "${MIGRATION_DSN:?connexion du propriétaire requise}" -X -v ON_ERROR_STOP=1 -f migrations/003.up.sql
python cli.py --service aw_leparking_writer status
python cli.py --service aw_leparking_writer plan --archive "$BATCH" --country FRANCE
python cli.py --service aw_leparking_writer collect-segments --archive "$BATCH" --max-listings 30
python cli.py --service aw_leparking_writer plan --archive "$BATCH" \
  --country BELGIQUE --country ALLEMAGNE --country ESPAGNE --country ITALIE \
  --country SUISSE --country LUXEMBOURG
python cli.py --service aw_leparking_writer collect-segments --archive "$BATCH" --max-listings 5000
python cli.py --service aw_leparking_writer status
```

Sans filtre pays, le plan couvre tous les pays publiés. Le plan global réunit
l’index A–Z et les marques de la page générale. Pour les marques supplémentaires,
la recherche publique fournit le libellé et l’identifiant via ses champs
cachés, ou via le libellé sélectionné et l’identifiant concordant des cartes.
Une identité ambiguë figure dans `unresolved` sur stderr et rend le run
`partial_brand_plan` (code 2). La sortie de diagnostic donne aussi les marques
mesurées du mois, la somme de leurs comptes et le total courant du site. Pour
isoler un essai, ajouter `--brand Audi`. Chaque pays validé devient collectable
immédiatement après la fin du run ou une interruption. Le verrou de session
sérialise planification et collecte. Les sondes réussies figurent dans les reçus
privés, y compris celles d’un pays interrompu.

Le tri par défaut couvre France, Belgique, Allemagne, Espagne, Italie, Suisse,
Luxembourg, puis les pays classés selon le volume de la page générale, toutes
marques confondues. Pour changer la liste, répéter `--country-priority NOM`
dans l’ordre souhaité sur `collect-segments`. Le budget d’exécution et, si configuré, le quota mensuel s’appliquent à l’admission.

Interroger avec `psql 'service=aw_leparking_writer'`. La première requête
compte une lecture de marque et les sondes de pays validées. Les tentatives
échouées ou interrompues se comptent dans les reçus, et les lectures communes
de l’index et de la page générale s’ajoutent par exécution.

```sql
SELECT b.month,b.brand,b.expected,1+coalesce(sum(c.probes),0) AS requetes
FROM aw_leparking.brand_plan b LEFT JOIN aw_leparking.country_plan c USING(month,brand_id)
GROUP BY b.month,b.brand,b.expected ORDER BY b.month DESC,requetes DESC;
SELECT month,brand,country,year_min,split_expected,model_sum,split_expected-model_sum AS ecart
FROM aw_leparking.segment WHERE model_sum IS NOT NULL AND model_sum<>split_expected;
SELECT month,brand,country,year_min,model,expected FROM aw_leparking.segment
WHERE model_id IS NOT NULL AND capped ORDER BY expected DESC;
```

Si le site publie moins de modèles que le compte parent, le premier diagnostic
d’écart chiffre la partie sans enfant. Aucun filtre de reste n’a été observé.
Si toute facette manque, le parent garde son plafond. Pour revenir à 002,
arrêter les lots, sauvegarder les points de reprise 003 si nécessaires et lancer
`psql "$MIGRATION_DSN" -X -v ON_ERROR_STOP=1 -f migrations/003.down.sql`.
Reprendre avec le code 002. Les enfants perdent leurs curseurs au rollback.

## Migrations du catalogue privé

Après 001, 002 puis 003 (plan de collecte), le propriétaire du schéma applique
`psql "service=aw_migration" -X -v ON_ERROR_STOP=1 -f migrations/004.up.sql`.
004 installe l’extension de confiance `pg_trgm` dans `public` (privilège CREATE
sur la base requis) et construit les index des deux vues matérialisées en
autocommit. Une relance reprend les index invalides. Le retrait applicatif
précède `004.down.sql`, exécutée de la même façon.

[Cadence de rafraîchissement, droits et retrait](../../docs/operations/PRIVATE_CATALOG_RELEASE.md#migration-004-et-surveillance)

Après 004, créer le login dédié puis appliquer 005, exécuter une première fois
`refresh_catalog.py` et activer le minuteur utilisateur selon la procédure liée
ci-dessus. Le script utilise les services libpq `aw_leparking_refresher` et
`aw_leparking_reader`. Le lecteur mesure la fraîcheur après chaque tentative. Les seuils par défaut sont de 8 h de retard de projection et de 48 h depuis la dernière observation.

| Clé consultative | Utilisation |
| --- | --- |
| (211, 0) | Verrou de session du collecteur |
| (211, 1) | Verrou transactionnel du quota dans `save()` |
| (211, 2) | Verrou de session du rafraîchissement des projections |
| (211, 3) | Barrière transactionnelle de démarrage du collecteur continu et de l’expiration hors ligne (TASK-0222). Distincte de (211, 2) : un rafraîchissement en cours ne bloque ni l’un ni l’autre |

## Référentiel des marques et modèles

Après 005, le pilote applique successivement `migrations/006.up.sql` et
`migrations/007.up.sql` avec le propriétaire
du schéma. Les rôles nommés doivent déjà exister et disposer de USAGE sur
le schéma. Lancer mensuellement ou au début de chaque plan.

```sh
python cli.py --service aw_leparking_writer taxonomy --archive "$ARCHIVE"
```

La commande lit l’index A–Z et une page par marque, archive chaque réponse
et attend au moins 1,5 s avant chaque GET. Elle utilise le verrou du collecteur.
Les pages sont hors quota d’annonces. Un défi arrête le run. Si au plus 5 %
des marques ont une erreur HTTP de page (y compris 404 et 5xx) ou une structure inconnue, la publication
conserve leurs lignes précédentes, ou produit une ligne marque seule pour une
nouvelle marque. Dès le dépassement du seuil, la collecte s’arrête avant le GET suivant et le référentiel reste intact. Le reçu JSON
liste les marques en échec et compte les collisions de clés ; le premier
libellé dans l’ordre des pages gagne. Les erreurs de transport et TLS
interrompent le run. Relancer avec la même archive privée pour reprendre les
pages validées. Un bloc corrompu du point de reprise est écarté et sa page relue. Après sept jours, la reprise expire et l’index est relu.
La publication remplace les lignes de `aw_leparking.taxonomy_site` dans une transaction.
### Contrat de lecture AutoFind

Lire `aw_leparking.taxonomy` et joindre les annonces sur `(brand_key, model_key)`.
La source `site` a priorité pour chaque couple et conserve aussi les marques
sans modèle. La source `listing` complète les couples absents à partir des
facettes marque et modèle de `catalog_choices`, matérialisées chaque heure
sur les annonces éligibles. Une annonce sans modèle ne crée aucun filtre modèle.

| Colonne | Signification |
| --- | --- |
| `brand` | Libellé en majuscules de l’index, ou de la facette marque si elle seule connaît la marque. |
| `brand_display` | Texte à afficher. Le libellé site prime. À défaut, la casse mixte est conservée ou le nom est capitalisé par mot en respectant les sigles et particules. |
| `brand_key`, `model_key` | Clés de rapprochement normalisées par le catalogue. |
| `model` | Libellé du modèle du site ou de la facette modèle. Un compteur nul du site donne `model` et `model_key` NULL. |
| `brand_slug` | Slug du répertoire site, NULL pour une marque connue uniquement par les annonces. |
| `model_id` | Identifiant du modèle si fourni par le site, NULL pour la source `listing`. |
| `seen_at` | Horodatage de la ligne site ou dernière observation éligible du couple. |
| `source` | `site` pour le répertoire et `listing` pour le complément observé. |

Pour revenir à 006, suspendre `taxonomy`, appliquer `migrations/007.down.sql`
et rétablir la version 006 du connecteur avant le prochain chargement.
Les lignes site restent en place. Pour revenir ensuite à 005, garder
`taxonomy` suspendue, sauvegarder le référentiel si nécessaire et appliquer
`migrations/006.down.sql`.

## Collecte continue

La décision du 7 décembre, le calcul du débit et la sémantique des retraits figurent dans [ADR-0050](../../docs/decisions/ADR-0050-leparking-collecte-continue.md). Le nouveau processus partage le verrou de session du pilote historique (211,0). Sa barrière de démarrage, partagée avec l’expiration hors ligne, utilise (211,3). Le processus de rafraîchissement horaire conserve son verrou distinct (211,2) et son rôle dédié.

### Mise en service par le pilote après accord

1. Vérifier la révision relue, la sauvegarde restaurable, le rôle écrivain et les services libpq. Relever les tailles de la base, des deux projections, du WAL et les octets/inodes disponibles sur les volumes PostgreSQL et archive. Comparer à [l'étude de capacité et à ses points de décision](../../docs/operations/LEPARKING_CAPACITE.md). Vérifier la fenêtre approuvée de huit jours.
2. Suspendre les écrivains et le rafraîchissement selon [la procédure de la base](../../docs/operations/CATALOG_DATABASE.md), étapes 1 à 3. Si l’ancienne boucle transitoire tourne, attendre la fin du lot et exécuter `systemctl --user stop aw-leparking-collect.service` pendant la pause. Arrêter ensuite le minuteur horaire, puis attendre la fin du service déjà lancé : aucune des deux unités ne doit être `activating`, `active` ou `deactivating`. Tant que la collecte est arrêtée depuis plus de 48 h, `aw-leparking-catalog-refresh.service` termine son rafraîchissement puis sort avec le code 4 (`collection_stale`) : l’état `ActiveState=failed`, `Result=exit-code`, `ExecMainStatus=4` est alors attendu, à vérifier avec `journalctl --user -u aw-leparking-catalog-refresh.service -n 5`. De même, l’ancienne boucle arrêtée sur `quota_exceeded` peut afficher `failed` avec `ExecMainStatus=2`. Ce cas remplace ici le critère `Result=success` de la procédure de la base. Le critère bloquant reste l’absence de session dans `pg_stat_activity`.
   ```sh
   systemctl --user stop aw-leparking-catalog-refresh.timer
   systemctl --user show -p ActiveState -p Result -p ExecMainStatus aw-leparking-collect.service aw-leparking-catalog-refresh.service
   psql 'service=aw_migration' -X -Atc "SELECT usename,state,count(*) FROM pg_stat_activity WHERE usename IN ('aw_leparking_writer','aw_leparking_refresher') GROUP BY 1,2"
   ```
   La dernière commande ne doit renvoyer aucune ligne. Sinon, ne pas appliquer 009 : identifier la session et attendre sa fin. Suspendre aussi les autres écritures administratives. Les migrations 001 à 007 doivent être installées. Sur la base approuvée, appliquer une fois, depuis le répertoire du connecteur :
   ```sh
   psql 'service=aw_migration' -X -v ON_ERROR_STOP=1 -f migrations/008.up.sql
   psql 'service=aw_migration' -X -v ON_ERROR_STOP=1 -f migrations/009.up.sql
   systemctl --user start aw-leparking-catalog-refresh.timer
   ```
   008 construit l’index pays en autocommit. 009 exécute ses DDL dans sa propre transaction et s’arrête à la première erreur. Le compteur est initialisé sous verrou avec les enregistrements existants. La migration conserve les 6 033 segments historiques. Le schéma 009 utilise des tables de travail distinctes pour le cycle mondial.

   Verrous de 009, tenus jusqu’au COMMIT : SHARE ROW EXCLUSIVE sur `monthly_quota`, SHARE sur `observation` dès la création de l’index de rejeu (écritures bloquées, lectures permises), ACCESS EXCLUSIVE sur `listing` dès l’ajout des colonnes. Toute lecture de `listing` ou de la vue `catalogue` attend, dont un rafraîchissement horaire. Le lecteur privé interroge les projections matérialisées et n’attend pas. 009 fixe `lock_timeout` à 10 s : si une session retient une table, la migration échoue sans rien appliquer. On la relance après la fin de cette session. Durées mesurées au banc `benchmark-migration-009.sh` dans les conditions décrites dans [l’étude de capacité](../../docs/operations/LEPARKING_CAPACITE.md#migration-009) : 1,9 à 2,0 s au total sur une copie de 800 000 offres, dont 1,4 s pour l’index de `observation` et environ 0,35 s de verrou exclusif sur `listing`.
3. Depuis le répertoire du connecteur d'un **checkout complet figé à la révision approuvée**, préparer le lien de release et les unités utilisateur. Le code localise le registre dans ce checkout. Les fichiers libpq du compte d'exploitation restent privés et le venv existant fournit les dépendances de requirements.txt.
   ```sh
   install -d -m 700 ~/.config/systemd/user ~/.config/aw-leparking ~/.local/share/aw-leparking
   ln -sfnT "$PWD" ~/.local/share/aw-leparking/continuous
   install -m 644 systemd/aw-leparking-continuous.service systemd/aw-leparking-cycle-check.{timer,service} ~/.config/systemd/user/
   systemctl --user daemon-reload
   ```
4. **Collecteur.** Le fichier `~/.config/aw-leparking/continuous.env` (0600) est lu par la seule unité `aw-leparking-continuous.service`. Y fixer `LEPARKING_ACTIVE_LIMIT=2000000` (défaut). France, Belgique, Allemagne, Espagne, Italie, Suisse et Luxembourg précèdent les autres pays. Le mode `unlimited` demande une qualification préalable du catalogue à 16 M. Une baisse sous le stock actif arrête le collecteur ; rétablir un palier compatible. Fixer si nécessaire LEPARKING_RPS (2,0 par défaut, 2,5 au plus, syntaxe fichier `2.0`), LEPARKING_HEAD_RPS (0,2 par défaut, au plus 0,5 et au plus LEPARKING_RPS), LEPARKING_STREAMS (8), LEPARKING_ARCHIVE_DAYS (3), LEPARKING_DB_GIB (72) et LEPARKING_RESERVE_GIB (40). Une valeur hors bornes empêche le démarrage. Omettre LEPARKING_MONTHLY_LIMIT ou le laisser vide pour l’illimité ; fixer un entier positif pour le réactiver. Un plafond déjà dépassé bloque les nouvelles identités.

   **Lecteur.** `LEPARKING_DISPLAY_DAYS` n’a aucun effet dans `continuous.env`. Il appartient à l’environnement du lecteur privé `aw-private-catalog.service`, unité système produite par le générateur `/etc/systemd/system-generators/aw-private-unit-generator`. L’unité installée, relue avec `systemctl cat aw-private-catalog.service` le 8 décembre, ne définit pas cette variable : le lecteur publié applique donc le défaut de 8 jours de `catalog_reader.py`. Pour raccourcir la fenêtre, le pilote crée sous root `/etc/systemd/system/aw-private-catalog.service.d/91-leparking-display.conf` avec `[Service]` et `Environment=LEPARKING_DISPLAY_DAYS=<entier ≥ 1>`, comme pour `90-leboncoin.conf`. Il exécute ensuite `systemctl daemon-reload` puis `systemctl restart aw-private-catalog.service`. Au-delà de 8, la fenêtre reste bornée à huit jours et par la durée du droit. Publier le lecteur **après** l’étape 5 : attendre les premières pages admises et un rafraîchissement horaire réussi. Sinon, une fois la collecte arrêtée depuis plus de 192 h, le lecteur à huit jours ne montre plus aucune annonce Le Parking et la sonde de préparation échoue faute d’annonce visible. Suivre la [procédure de publication](../../docs/operations/PRIVATE_CATALOG_RELEASE.md) après fusion par le propriétaire et CI verte sur le SHA de main. Au moment de publier, exécuter `git rev-parse "$sha:infra/private-web/gateway.py"` et appliquer le contrat correspondant au blob : `parking-preview` ou, après #402, `member-analyser` avec son patch publisher. En cas de blob inconnu, faire qualifier le contrat avant publication.
5. Le pilote démarre puis observe la montée progressive, les refus et le coût PostgreSQL :
   ```sh
   systemctl --user enable --now aw-leparking-cycle-check.timer aw-leparking-continuous.service
   journalctl --user -fu aw-leparking-continuous.service
   systemctl --user list-timers aw-leparking-cycle-check.timer
   ```

### Suivi, arrêt et reprise

Un passage complet commence au plus tôt 96 h après le début du précédent. Après la clôture, le collecteur ne lit plus que les têtes quotidiennes du dernier cycle, sur un flux et sous LEPARKING_HEAD_RPS. Il publie toutes les cinq minutes un événement `waiting` : heures restantes, têtes lues, places libres et plafond. Le même contrôle purge l’archive, marque les retraits et vérifie la capacité. Pendant un passage, le journal agrégé publie par minute les pages et cartes par heure (têtes et sondes comprises pour les requêtes), débit autorisé, erreurs temporaires, backoff, annonces distinctes balayées, feuilles finies/incomplètes, temps écoulé et ETA. L'ETA utilise la progression distincte depuis le début du cycle (admissions et identités différées faute de place). Elle reste inconnue avant les premières admissions et peut augmenter à la découverte d'une grosse partition. Le minuteur horaire contrôle également l’expiration après 192 heures lorsque le collecteur est à l’arrêt. Il prend le même verrou avec le service écrivain pour ce seul marquage, puis lit la santé avec le rôle lecteur. Il publie une alerte dans le journal utilisateur et sort avec le code 3 dans quatre cas : aucun passage commencé depuis 97 h (échéance de 96 h et une heure de marge), dernier passage plus long que 96 h, dernière clôture complète datant de plus de 120 h, ou dernière clôture partielle. Le seuil de 120 h tolère 24 h d’écart de durée entre deux passages. L’absence de tout cycle déclenche aussi l’alerte. Le code 5 indique des métriques indisponibles. Brancher la même surveillance des échecs systemd que pour aw-leparking-catalog-refresh. Les journaux n'incluent ni HTML, ni URL d'annonce, ni texte de carte.

```sql
SELECT * FROM aw_leparking.sweep_health;
SELECT id, started_at, finished_at, status, unique_seen, deferred_count, active_limit, site_expected FROM aw_leparking.sweep ORDER BY id DESC LIMIT 3;
SELECT state,reason,count(*) FROM aw_leparking.sweep_segment
 WHERE cycle=(SELECT max(id) FROM aw_leparking.sweep) GROUP BY state,reason;
```

Pour suspendre, utiliser `systemctl --user stop aw-leparking-continuous.service`. Le curseur de la dernière page admise et ses observations sont atomiques. Le redémarrage par `systemctl --user start aw-leparking-continuous.service` reprend le cycle ouvert, rend les feuilles en vol disponibles et repart au débit prudent. Les refus permanents arrêtent le service avec le code 2 sans relance automatique. Examiner le statut HTTP du reçu privé, l'échéance Retry-After, le quota et la capacité avant une reprise décidée par le pilote. Après résolution du refus et accord de reprise, archiver puis déplacer le fichier privé `sweep-archive/source-stop.json` hors de la racine. Sa présence interdit tout nouveau départ HTTP, même après redémarrage du VPS. Un arrêt brutal par signal anormal est relancé après cinq minutes. Pour actualiser le référentiel via la commande historique taxonomy, suspendre le service, exécuter la commande, puis reprendre. Le plan du cycle suivant relit l'index public.

L'archive exclusive `sweep-archive/sweep-YYYYMMDDHH/` contient gzip et reçus privés. La purge horaire par âge est contrôlée chaque minute de collecte, avec une granularité d'une heure. Le seuil de réserve vérifie le système de fichiers de cette archive. Une réserve d'inodes de 1 % (entre 4 096 et 65 536) protège également l'écriture des petits reçus. Si le volume PostgreSQL est distinct, surveiller son espace libre, y compris WAL, fichiers temporaires et sauvegardes. Une longue interruption suspend la purge : le pilote peut relancer uniquement le nettoyage hors collecte via le venv, depuis le répertoire du connecteur :

```sh
python -c 'from datetime import datetime,UTC; from pathlib import Path; import archive,continuous; continuous.purge(archive.archive_root(Path.home()/".local/share/aw-leparking/sweep-archive"),3,datetime.now(UTC))'
```

### Retour arrière

Exécuter `systemctl --user disable --now aw-leparking-continuous.service aw-leparking-cycle-check.timer` puis `systemctl --user stop aw-leparking-cycle-check.service` et attendre la fin des écritures. Suspendre aussi le rafraîchissement comme à l’étape 2 : `systemctl --user stop aw-leparking-catalog-refresh.timer`, attendre qu’aucune unité ne soit en cours et vérifier qu’aucune session `aw_leparking_writer` ou `aw_leparking_refresher` ne reste dans `pg_stat_activity`. Sauvegarder les états de cycle si leur historique doit rester consultable. Exécuter `psql 'service=aw_migration' -X -v ON_ERROR_STOP=1 -f migrations/009.down.sql` avec le propriétaire du schéma ; comme 009.up, il abandonne sans rien appliquer après 10 s d’attente de verrou. Relancer ensuite `systemctl --user start aw-leparking-catalog-refresh.timer`. Retirer les unités utilisateur installées (`rm ~/.config/systemd/user/aw-leparking-continuous.service ~/.config/systemd/user/aw-leparking-cycle-check.{timer,service}` puis `systemctl --user daemon-reload`) et, s’il a été créé, le drop-in root `/etc/systemd/system/aw-private-catalog.service.d/91-leparking-display.conf` (puis `systemctl daemon-reload` et `systemctl restart aw-private-catalog.service`). Restaurer enfin la release précédente du lecteur et du collecteur. Le down conserve listings, observations, pages et toutes les identités mensuelles ; il retire les curseurs et les marques de retrait propres à 009. Pour revenir au filtre pays de #396, conserver 008. Pour retirer également les schémas antérieurs, respecter 009.down → 008.down (autocommit) → 007.down. Un rafraîchissement des projections par le rôle dédié republie la vue restaurée, soumise à la fenêtre du lecteur précédent. Le code historique rétablit sa limite de 800 000. Ne relancer la collecte historique qu'au débit et au périmètre choisis par le pilote. Les anciens reçus expirés ne sont récupérables que sur sauvegarde.

Pour diagnostiquer une clôture partielle avec toutes les feuilles apparemment terminées, comparer `unique_seen + deferred_count` à `least(site_expected,active_limit)`, puis les sondes d'un parent aux comptes de ses enfants :

```sql
SELECT p.key,p.measured,sum(CASE WHEN c.state='outside' THEN c.expected ELSE c.measured END) AS enfants
FROM aw_leparking.sweep_segment p LEFT JOIN aw_leparking.sweep_segment c ON (c.cycle,c.parent)=(p.cycle,p.key)
WHERE p.cycle=(SELECT max(id) FROM aw_leparking.sweep WHERE finished_at IS NOT NULL) AND p.state='split' AND NOT p.boundary
GROUP BY p.key,p.measured HAVING coalesce(sum(CASE WHEN c.state='outside' THEN c.expected ELSE c.measured END),0)<>p.measured;
```
