# Collecte privée Le Parking

Depuis ce dossier, utiliser Python 3.11+ dans un environnement virtuel et installer `python -m pip install -r requirements.txt`. La CLI emploie la révision du registre présente dans le même checkout. La déclaration du propriétaire du 2 décembre 2026 attribue à ADS4ALL l’autorisation de collecter et importer au catalogue au plus 800 000 annonces distinctes par mois. Le propriétaire n’a transmis aucune pièce contractuelle. La révision initiale porte le statut juridique `licensed_partner`. L’exécution manuelle du pilote est distincte de l’activation d’un service en production.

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

Pour un retour arrière, arrêter le lancement des lots, conserver une sauvegarde si les observations doivent survivre et faire appliquer `migrations/001.down.sql` par le propriétaire. Cette opération détruit les tables du connecteur. La suppression des archives et des rôles relève du pilote.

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

Sans `--brand`, plan parcourt toutes les marques que la page expose avec un
compte. Sur la page qualifiée, le site expose 30 marques. Une marque est
planifiée en une transaction pour le mois UTC. Une relance saute les marques
déjà planifiées. Les comptes sont des instantanés ; des annonces sans année
peuvent échapper aux partitions par année. Le coût réseau du plan dépend des
facettes trop grandes. Chaque requête est sérielle et espacée d’au moins 1,5 s.
La planification archive les pages sans importer leurs annonces.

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
`aw_leparking_reader`. Le code 2 et le journal JSON signalent un échec ou un
retard de projection supérieur à huit heures. Le verrou (211, 1) couvre les deux
rafraîchissements et la lecture des métriques après commit.
