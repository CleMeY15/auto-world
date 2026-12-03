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
dans l’ordre souhaité sur `collect-segments`. Le budget d’exécution et le
quota de 800 000 identifiants distincts par mois s’appliquent à l’admission.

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
