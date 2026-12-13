# Publication du catalogue PostgreSQL derrière la connexion AutoFind

Le catalogue membre ouvre directement Le Parking depuis le 3 décembre 2026. Le pilote installe d’abord sous contrôle root les scripts protégés et les sondes du publisher. Il publie ensuite le produit et le lecteur ensemble. L’ancien preflight interroge `/internal/catalog` et recevrait un 404 du nouveau lecteur, ce qui bloquerait le démarrage du frontal.

### Réactiver Leboncoin

Le pilote crée les deux fichiers suivants avec le même contenu. Les données restent en base.

- `/etc/systemd/system/aw-private-product.service.d/90-leboncoin.conf`
- `/etc/systemd/system/aw-private-catalog.service.d/90-leboncoin.conf`

```ini
[Service]
Environment=LEBONCOIN_CATALOGUE_ENABLED=1
```

Puis il recharge les unités et redémarre le lecteur et le produit.

```sh
systemctl daemon-reload
systemctl restart aw-private-catalog.service aw-private-product.service
```

Le [dossier de recette synthétique](PRIVATE_RECETTE.md) décrit la deuxième destination demandée pour les essais du prototype.

Le composant produit cible les vues de lecture de la base `autoworld`. La mise en service utilise le publisher installé directement sur le VPS `srv2160688`. Son code de transaction et son admission sont installés sous `/usr/local/libexec/aw-private-publish` et `/etc/aw-private-publish`. La commande déléguée au compte produit accepte une révision de `main` pour le catalogue. `autofind-release status` donne la dernière publication et son identifiant de build.

## Présenter les sources à la revue

Avant la construction, lancer le vérificateur depuis sa copie de confiance. Fournir le miroir Git administré, les identifiants complets de la base examinée et du candidat, ainsi que le TAR non compressé produit par `git -c tar.umask=0002 archive --format=tar "$revision"` sur cet hôte. Conserver le TAR en lecture seule pendant la revue et vérifier son empreinte au moment de son utilisation.

```sh
python3 -I -B "$outils/infra/private-web/catalog/verify-source.py" \
  --repository "$miroir" --base "$base" --revision "$revision" --archive "$archive"
```

Le vérificateur régénère son TAR témoin dans un dépôt nu temporaire qui lit les objets du miroir. Il utilise les attributs versionnés sans reprendre les filtres locaux du miroir. Un attribut qui retire ou transforme un fichier empêche de qualifier un export intégral. Le rapport JSON fournit les deux arbres, le SHA-256 du TAR et tous les chemins ajoutés, modifiés ou supprimés, avec leurs modes et objets Git. Rejouer la comparaison pour chaque base pertinente, notamment la version en service et le socle d’acquisition. La commande rend un code non nul si une entrée Git manque, si son contenu exporté diffère ou si un sous-module demande une revue distincte. La décision du gestionnaire sur le périmètre logiciel et les autorisations des données reste obligatoire avant la préparation.

## Préparer la version

1. Partir du SHA intégré, accepté et vérifié par le publisher. Dans son espace de build non privilégié, conserver l’installation depuis le lockfile et exécuter `sh infra/private-web/catalog/build-release.sh build`. Le hook construit la bibliothèque du registre et Next avec les dépendances du workspace. Geler l’arbre complet du produit, notamment les `dist`, dépendances de production, routes Next, lecteur Python, requête SQL et scripts de contrôle. Appliquer la vérification de manifeste déjà utilisée par le publisher.
2. Sur l’hôte candidat, qualifier les paquets Ubuntu `python3-gunicorn`, `python3-psycopg2` et sa dépendance `libpq5`. L’identité du lecteur utilise le Python système et le Node 22.23.2 de `/opt/aw-private-node`. Depuis l’arbre gelé, exécuter en compte non privilégié `sh infra/private-web/catalog/build-release.sh verify`. Un échec interdit la bascule. Les modules installés dans le répertoire personnel d’un développeur sont inaccessibles au service.
3. Vérifier la présence des deux vues de provenance dans la base existante. Sur le VPS, la migration additive `0004-catalog-provenance.up.sql` a été appliquée le 26 novembre 2026. Sur une cible qui en est dépourvue, l’appliquer après les migrations précédentes. Accorder au rôle `af_rust_export_reader` la lecture des deux vues `aw_acquisition_trial.catalog_rust_provenance` et `aw_acquisition_trial.catalog_dom_provenance` en complément des droits du lecteur existant. Contrôler son identité et les vues depuis sa configuration libpq. [Migrations et contrat du lecteur](../../connectors/leboncoin-spike/rust-export/README.md)
4. Installer sous contrôle root le registre effectivement approuvé dans `/etc/aw-private-web/src_leboncoin_fr.json`, son justificatif dans `/etc/aw-private-web/catalog-authorization` et l’admission explicite du site et des lots dans `/etc/aw-private-web/catalog-admission.json`. Leurs répertoires parents et les fichiers doivent respecter les contrôles d’intégrité du lecteur. Pour un justificatif privé, provisionner un groupe de lecture dédié dans `SupplementaryGroups=` du lecteur et utiliser ce groupe sur le fichier root en mode 0640. Garder la configuration libpq dans `/etc/aw-private-web/catalog-readonly.conf`, propriété root et mode 0600. Systemd en fournit une copie au seul lecteur via `LoadCredential`. Les preuves, sels de session et mots de passe restent hors du paquet Git. [Champs du registre et de l’admission des lots](../../packages/source-registry/README.md)

## Répéter sur le frontal candidat

Préparer sur loopback une pile de recette avec l’arbre gelé, un compte nominatif temporaire, des sockets et une base de sessions distincts de la pile en service. Utiliser le contrat des [unités et drop-ins](../../infra/private-web/catalog) pour le lecteur, le produit, l’autorité Django et le frontal. Le port candidat TLS est 18443 sur 127.0.0.1. Le navigateur et la sonde vérifient le nom et le certificat `autofind.tech`. Ne pas pointer le frontal en service vers cette pile pendant la préparation.

L’opérateur obtient une session de recette par le formulaire de connexion et conserve le cookie dans un fichier Netscape personnel de mode 0600. Le contrôle lit exclusivement le cookie de session HTTPS de ce domaine. En recette, utiliser le socket du lecteur candidat et les identifiants de recette. Depuis une identité ayant accès au socket, exécuter la sonde avec le Python système.

```sh
/usr/bin/python3 -I -B infra/private-web/catalog_release.py --loopback \
  --staging-reader-socket "$CANDIDATE_READER_SOCKET" --cookie-file "$COOKIE_FILE"
```

La sonde exige une ligne admise, relit sa fiche dans PostgreSQL par le lecteur puis cherche cette annonce dans le site après connexion. Elle compare l’URL source, la date et les références photo avec le HTML. Elle teste le refus anonyme, la désactivation de l’API démo et les redirections depuis l’accueil authentifié et `/demo`. Elle affiche uniquement le verdict. L’absence d’annonce empêche l’acceptation initiale. Le précontrôle ordinaire `preflight.sh` accepte une base autorisée vide après la mise en service.

## Transaction du publisher et reprise

La transaction privilégiée du VPS intègre ces étapes. Son installation et la modification de ses fichiers protégés exigent les droits système correspondants.

1. Sous le verrou de publication, revalider le SHA, les digests du produit et des fichiers protégés, l’admission active, le verdict de recette et la santé du mode en service. Capturer dans le journal durable le SHA et le build ID des deux versions, le mode de chaque version, les fichiers présents **et absents**, le propriétaire, les permissions, le digest et l’état actif/activé des unités à restaurer. Conserver les fichiers sensibles dans l’espace de rollback root déjà prévu. Les vues SQL additives et les comptes existants restent disponibles aux deux versions.
2. Ajouter au périmètre de transaction le produit gelé, `gateway.py`, `preflight.sh`, `catalog_preflight.py`, les unités socket/service du lecteur, les trois drop-ins et les références aux décisions de publication effectivement lues par le lecteur. Sauvegarder les originaux avant installation. Requalifier les pins de la politique, de la phase de staging et du livecheck en distinguant le mode de la version précédente de celui du candidat. Un ancien build démo doit pouvoir passer son propre contrôle lors d’une restauration.
3. Arrêter le frontal concerné avant les échanges, puis les services cibles. Installer par renommages atomiques sur le même système de fichiers avec journal de phase et fsync. Recharger systemd, démarrer le socket, l’autorité et le produit puis le frontal avec son précontrôle. Confirmer le SHA/build ID servis. Exécuter la sonde ci-dessus sur le domaine réel avec une session de recette de la pile en service, en omettant `--loopback` et `--staging-reader-socket`. Vérifier ensuite la révocation du compte temporaire. Marquer la publication acceptée seulement après le contrôle HTTPS.
4. Si une phase échoue avant ce marqueur, empêcher tout trafic vers la version incomplète, restaurer le produit précédent et tous les fichiers protégés de son inventaire, retirer les fichiers absents avant l’opération, recharger systemd et rétablir exactement l’état des services précédent. Rejouer la santé et le contrôle fonctionnel propres à cette version. La reprise après interruption suit le même journal. Une restauration applicative n’efface ni la base véhicules ni les annonces ni la base des sessions.
5. Avant le premier passage en ligne, répéter dans la pile isolée un échec de la nouvelle sonde et une interruption après l’échange de version. Vérifier la reconstruction de l’ancien état, SHA/build ID, permissions, unités, sockets, refus anonyme et résultat fonctionnel après reprise. Conserver les seuls digests, statuts et résultats. Pour étendre le jeu de fichiers du publisher, installer les dépendances hôte et vérifier la reprise sur le VPS.

Pour revenir du catalogue Le Parking au produit `e052731b`, conserver les nouveaux scripts du publieur en place pendant la restauration du produit et sa recette. Une fois le catalogue précédent vérifié, restaurer éventuellement les scripts et la politique sauvegardés ensemble.

Les pièces et décisions de publication sont administrées indépendamment des versions du site. Un retour arrière applicatif ne restaure jamais une autorisation retirée ou un lot exclu.


## Livraison de l’identité AutoFindex et des filtres

La version web, le lecteur Python et sa requête SQL forment une même livraison. Le résultat de liste inclut désormais le vocabulaire des marques et accepte les bornes de prix, d’année et de kilométrage. La requête sélectionne les annonces admises correspondant aux critères avant de limiter la page. Le catalogue, les lots admis, les rôles et les DNS restent ceux du VPS.

Pour qualifier cette révision, intégrer au déployeur administré les opérations suivantes.

1. Vérifier la révision fusionnée et les empreintes du lecteur, de son SQL, du frontal et des assets publics. L’admission installée le 26 novembre réserve les révisions ordinaires aux changements applicatifs. Une révision qui modifie le lecteur ou le frontal demande un nouveau profil revu pour ces fichiers précis.
2. Livrer ensemble depuis la même archive Git `gateway.py`, `templates/launch.html`, `templates/access.html`, `templates/brand.css`, `launch/launch.js`, `launch/launch.webp` et `launch/wordmark.webp`. Le frontal de recette, la transaction en ligne et le journal de retour arrière doivent couvrir ces mêmes fichiers, y compris l’absence du nouveau logo dans la version précédente. Vérifier que le service lecteur utilise le Python et le SQL du build sélectionné.
3. Vérifier sur le frontal candidat que le logo et le globe s’affichent avant connexion, que les six étapes sont accessibles au clavier et que la connexion, la déconnexion et les refus anonymes conservent leur comportement. Les assertions de l’ancienne version portant sur le compte à rebours et les anciens boutons photo restent propres à cette version pour le retour arrière.
4. Avec une session temporaire, rechercher une annonce admise, appliquer puis retirer un filtre compatible avec ses données, ouvrir sa fiche et revenir à la liste filtrée. Comparer le résultat avec le lecteur, vérifier le décodage d’une vignette et d’une photo de fiche, puis révoquer la session. Refaire le parcours après publication et consigner le SHA, le build et les verdicts sans contenu d’annonce.
5. Répéter la restauration du produit et de tous les fichiers publics sur la pile isolée en injectant une erreur avant acceptation. La publication ordinaire repasse ensuite par `autofind-release prepare` et `autofind-release publish` pour la révision admise.
## Recherche détaillée

La marque, le modèle dépendant et le budget sont visibles à l’ouverture du catalogue. Une recherche peut combiner énergie, boîte, carrosserie, plage d’année et de kilométrage, portes, places, couleur, sellerie, première main, contrôle technique, carnet d’entretien, présence d’un prix et photos. Une fiche décrit les caractéristiques identifiées sur sa propre observation. L’interface reprend le principe des critères essentiels et de la recherche détaillée de [mobile.de](https://www.mobile.de/fr).

Pour les fiches DOM, le lecteur associe chaque critère à sa clé technique, à son libellé et à la preuve de la valeur conservée. Une donnée manquante, contradictoire ou hors vocabulaire reste inconnue. Les photos sont filtrées après vérification de la galerie. Les vues Rust historiques restent compatibles. La recherche sur des attributs Rust structurés utilise la colonne facultative `vehicle_features` lorsqu’elle est fournie par la vue de provenance.

Pour qualifier cette livraison, exercer une recherche multicritère sur deux pages, ouvrir une fiche et revenir aux mêmes critères, puis retirer un seul critère après un résultat vide. Le lecteur, sa requête et le site se publient à la même révision. Leur restauration utilise la transaction de publication existante. Les périmètres de source et de lots restent régis par le registre du VPS.

## Tri et photos dans les résultats

Le sélecteur « Trier par » conserve les critères actifs et repart de la première page. Les liens de pagination et de retour depuis la fiche conservent l’ordre. Le tri temporel porte sur la date d’observation du catalogue (capture ou export). Les valeurs inconnues suivent les valeurs renseignées dans les deux directions. L’ancienne URL sans tri conserve sa pagination numérique historique.

Livrer le web, le lecteur et la requête SQL ensemble avec la transaction de publication du projet. En recette, parcourir une liste filtrée triée par prix sur deux pages, inverser le tri et revenir d’une fiche. Sur une carte de plusieurs photos, passer à une autre photo puis ouvrir la fiche. Tester aussi une galerie indisponible et un prix inconnu. Le retour arrière restaure les trois composants à la révision précédente. Les lots de données gardent leur propre admission.

## Favoris de session (candidat TASK-0151)

Le frontal, la passerelle Django et le web forment une seule révision pour cette fonctionnalité. Le contrôle de session produit la portée locale des favoris et le frontal remplace l’en-tête entrant par la valeur de sa sous-requête. Une version incomplète doit laisser les favoris indisponibles. Le lecteur et les admissions existants gardent leur propre cycle.

La recette doit confirmer le refus anonyme de la page et de la lecture, y compris avec un en-tête client forgé, puis la séparation entre deux sessions sur le même navigateur, le nettoyage à la déconnexion et la relecture d’une référence retirée. Les journaux ne doivent contenir ni portée, ni identifiants, ni critères. Revenir au trio précédent dans la transaction de restauration documentée ci-dessus. Les clés locales versionnées deviennent inertes.

Pour qualifier le premier frontal qui transmet la portée des favoris, utiliser un profil navigateur vierge dans la session de test. Depuis une recherche filtrée, ajouter une annonce au clavier, ouvrir Favoris et vérifier que la relecture aboutit et que le lien affiché renvoie à la même fiche. Répéter sur la pile isolée en supprimant la transmission de la portée. La recherche doit rester lisible et la sonde doit échouer sur le favori. Exiger le succès de ce parcours dans les reçus de préparation et de bascule de la version concernée. La restauration applique les contrôles associés à la version restaurée. Le reçu conserve le verdict du parcours. [Répétition du 30 novembre](../validation/catalogue-c1602aab.md).


## Page précédente du catalogue membre

Sur une recherche filtrée et triée, suivre deux pages, ouvrir une fiche, revenir aux résultats puis remonter deux pages au clavier. Contrôler le retour depuis une dernière page devenue vide. Sans JavaScript, le lien du squelette ouvre la version HTML complète. La page précédente est disponible dans la limite des huit derniers départs portés par l’URL. Les anciens liens directs permettent de revenir au début. Le lecteur reçoit uniquement la fenêtre active et revérifie les lots à chaque lecture.

La qualification locale utilise des fixtures. La recette hébergée relève de la procédure de publication existante. Les compteurs HTTP de statut et de durée suffisent pour ce parcours. La restauration utilise la révision intégrée précédente, sans migration. Pour rouvrir un lien de cette version après restauration, retirer les paramètres web `trail` et `html` en conservant les critères et `after`.

## TASK-0213 · Activation privée de Le Parking

1. Faire relire la révision de la PR et son registre privé par le pilote. Le propriétaire fusionne dans `main`. Relever le SHA fusionné et le SHA/build actuellement servi avec `autofind-release status`. Pour **ce SHA de main**, vérifier la réussite de `ci.yml`, `tooling-compatibility.yml` et `prototype-web.yml` avec `gh run list --branch main --commit "$sha" --json workflowName,status,conclusion,url`. Le pilote confirme que la fenêtre de la politique est encore ouverte. La vue doit déjà fournir le contrat enrichi de TASK-0212.
2. Terminer la [mise en place du minuteur horaire](#migration-004-et-surveillance) avant cette étape. Sur la base `autoworld`, le propriétaire SQL du schéma et de la vue exécute la transaction ci-dessous. Aucun droit sur les tables, aucun nouveau fichier dans `/etc`, aucune installation root ni modification du publisher. Les trois fichiers de publication Leboncoin existants gardent leur cycle indépendant.

   ```sql
   BEGIN;
   GRANT USAGE ON SCHEMA aw_leparking TO af_rust_export_reader;
   GRANT SELECT ON aw_leparking.catalog_current, aw_leparking.catalog_choices TO af_rust_export_reader;
   COMMIT;
   ```

3. Depuis le compte délégué `autoworld`, lancer `sudo systemctl start aw-private-prepare.service`. Vérifier `systemctl show aw-private-prepare.service -p Result -p ExecMainStatus` (success, 0), le SHA candidat dans le reçu et la sonde de recette existante. Puis lancer `sudo systemctl start aw-private-publish.service`, vérifier les mêmes propriétés sur cette unité et le SHA/build servi avec `autofind-release status`.
4. Sans session, ouvrir `/catalogue?source=leparking` et vérifier la demande de connexion. En session membre, ouvrir le catalogue, vérifier une fiche Leboncoin connue puis suivre « Consulter Le Parking ». Filtrer, changer de page, ouvrir une fiche et vérifier la photo, l’attribution, l’URL d’origine et la fiche secondaire lorsqu’elle est fournie. Confirmer le nouvel onglet et la conservation des filtres au retour. Ajouter un favori de chaque source et ouvrir la comparaison. Conserver SHA, build et verdicts dans le reçu de recette.
5. Pour retirer Le Parking, le même administrateur SQL exécute la transaction suivante. Vérifier en session neuve que le lien de découverte disparaît, qu’une ancienne URL Le Parking ne livre plus les données et qu’une fiche Leboncoin fonctionne toujours.

   ```sql
   BEGIN;
   REVOKE SELECT ON aw_leparking.catalog_current, aw_leparking.catalog_choices FROM af_rust_export_reader;
   REVOKE USAGE ON SCHEMA aw_leparking FROM af_rust_export_reader;
   COMMIT;
   ```

6. Si un retour applicatif est nécessaire après une bascule acceptée, préparer une PR de revert de TASK-0213 depuis `main` (pour un merge commit, `git revert -m 1 "$sha"`, pour un squash, `git revert "$sha"`). Faire fusionner le revert par le propriétaire, puis rejouer les étapes 1, 3 et le contrôle Leboncoin de l’étape 4. Pendant une bascule en échec, utiliser la restauration transactionnelle décrite plus haut. La révocation SQL reste effective dans les deux cas.

### Migration 004 et surveillance

Appliquer 001 → 002 → 003 (#373) → 004 avant l’étape 2. Le propriétaire du schéma exécute `psql "$MIGRATION_DSN" -X -v ON_ERROR_STOP=1 -f connectors/leparking/migrations/004.up.sql` avec CREATE sur la base pour installer pg_trgm dans public. Exécuter le fichier en autocommit. Il détecte les index invalides de 004, les retire et reprend les constructions. Avant de rejouer 004, arrêter le minuteur puis le service avec `systemctl --user stop aw-leparking-catalog-refresh.timer` et `systemctl --user stop aw-leparking-catalog-refresh.service`. Rejouer 004 intégralement puis reprendre la vérification initiale avant de redémarrer le minuteur. Contrôler l’espace libre pour les vues, index, fichiers temporaires et WAL. Restaurer le lecteur précédent avant de passer `004.down.sql` par la même commande. L’extension reste disponible aux autres consommateurs.

Après 004, l’administrateur SQL crée une seule fois le login dédié avec `CREATE ROLE aw_leparking_refresher LOGIN CONNECTION LIMIT 2;` puis définit son secret avec `\password aw_leparking_refresher` dans psql. Dans `~/.config/aw-leparking/pg_service.conf` du compte autoworld, reprendre les paramètres du service lecteur sous `[aw_leparking_refresher]` avec `user=aw_leparking_refresher`. Ajouter à `~/.config/aw-leparking/pgpass` une entrée correspondant à cet hôte, port, base et login. Protéger ces deux fichiers en mode 0600. La migration 005 utilise le propriétaire des tables et projections. Le login dédié reçoit USAGE et MAINTAIN. Le lecteur existant obtient les quatre agrégats de suivi par une vue.

Depuis la racine du checkout admis, sous le compte Unix autoworld, appliquer 005 et lancer le rafraîchissement initial.

```sh
export PGSERVICEFILE="$HOME/.config/aw-leparking/pg_service.conf"
export PGPASSFILE="$HOME/.config/aw-leparking/pgpass"
psql "$MIGRATION_DSN" -X -v ON_ERROR_STOP=1 -f connectors/leparking/migrations/005.up.sql
install -m 0644 connectors/leparking/refresh_catalog.py "$HOME/.local/share/aw-leparking/"
"$HOME/.local/share/aw-leparking/venv/bin/python" "$HOME/.local/share/aw-leparking/refresh_catalog.py"
```

Vérifier le statut JSON `ok` et le code 0 avant d’installer le minuteur. Si le statut est `skipped_busy`, vérifier le résultat du passage concurrent.

```sh
install -d "$HOME/.config/systemd/user"
install -m 0644 connectors/leparking/systemd/aw-leparking-catalog-refresh.* "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user enable --now aw-leparking-catalog-refresh.timer
systemctl --user list-timers aw-leparking-catalog-refresh.timer
systemctl --user --failed
journalctl --user -u aw-leparking-catalog-refresh.service -n 30
```

Reprendre ensuite les étapes 2 à 4 (droits du lecteur produit, prepare, publish et recette). Le journal JSON donne `refresh_status` (ok, error, skipped_busy), les durées, les tailles des projections, `lag_seconds`, `collected` (max(last_seen)) et `collection_age_seconds`. Le lecteur mesure après chaque tentative, même en cas d’erreur ou de chevauchement.

| Code | Interprétation et action |
| --- | --- |
| 0 | Métriques dans les seuils. Une erreur isolée de rafraîchissement apparaît avec son étape et son SQLSTATE. |
| 2 | Arguments invalides. Vérifier la commande. |
| 3 | `stale` : retard strictement supérieur à `--max-lag-hours` (8 h par défaut), ou collecte présente et projection vide. |
| 4 | `collection_stale` : collecte vide ou âge strictement supérieur à `--max-collection-age-hours` (48 h par défaut). Cette alerte est prioritaire si les deux seuils sont dépassés. Abaisser ce seuil quand le scan toutes les 8 h sera en service. |
| 5 | `metrics_error` : mesure impossible. Vérifier le lecteur et le peuplement des vues. |

Les codes 2 à 5 placent l’unité en état `failed`. Cet état constitue l’alerte, visible avec `systemctl --user --failed`. Consulter le détail avec `journalctl --user -u aw-leparking-catalog-refresh`. Aucune notification active (`OnFailure=`) n’est configurée. Le choix du canal revient au propriétaire. Une exception imprévue ou l’absence de psycopg2 peut produire le code 1. Si `TimeoutStartSec` expire, systemd arrête le processus sans ligne JSON finale.

Contrôler aussi les observations éligibles dans la fenêtre de publication. Investiguer un résultat faux, y compris une source vide.

```sql
SELECT max(last_seen) AS derniere_observation,
       coalesce(max(last_seen) >= now() - interval '30 days', false) AS fraiche
FROM aw_leparking.catalog_current WHERE eligible;
```

Si une vue est non peuplée, arrêter le minuteur et le service comme avant une reprise de 004. Le propriétaire repeuple les deux vues dans cet ordre, pendant une fenêtre de maintenance car les lectures peuvent attendre.

```sql
BEGIN;
REFRESH MATERIALIZED VIEW aw_leparking.catalog_current;
REFRESH MATERIALIZED VIEW aw_leparking.catalog_choices;
COMMIT;
```

Relancer le script, vérifier `ok` et le code 0, puis redémarrer le minuteur.

Pour retirer le minuteur, exécuter `systemctl --user disable --now aw-leparking-catalog-refresh.timer`, puis `systemctl --user stop aw-leparking-catalog-refresh.service`. Retirer les deux fichiers d’unité installés et exécuter `systemctl --user daemon-reload`. Appliquer `005.down.sql` avec le même service de migration avant tout retrait de 004. Les identifiants du login dédié sont gérés séparément par l’administrateur.

L’accord ADS4ALL déclaré par le propriétaire est sans échéance. Le registre de publication fait l’objet d’un réexamen annuel. Sur la révision livrée, exécuter `node packages/source-registry/bin/leparking-catalog-grant.mjs`, contrôler son statut et comparer le champ UTC `valid_until` à la date courante. Alerter en cas d’échec ou si la durée restante est inférieure à trente jours. Avant échéance, le pilote reconfirme le périmètre avec le propriétaire, ajoute une révision du registre avec les dates et preuves de revue, puis vérifie la décision consommateur et le rejet à échéance. Après revue et fusion de la PR, reprendre les contrôles du SHA main, prepare, publish et la recette membre des étapes 1 à 4.

Le catalogue de liste utilise le streaming Next.js. Lorsque les en-têtes HTTP 200 ont été envoyés, une panne du lecteur produit la bannière « Le catalogue est momentanément indisponible » et le lien de reprise dans le document. Surveiller le statut 503 du lecteur interne pour détecter ces pannes. Le statut HTTP de la page de liste ne suffit pas.

## Requalification après changement de workflows ou de .gitattributes

1. Figer le SHA complet de `refs/heads/main`, son arbre, le dernier SHA servi et le build ID. Relever les PR intégrées entre ces deux versions, y compris les PR fusionnées dans une branche intermédiaire. Pour chaque changement d’autorité, identifier le commit auteur et la décision du propriétaire.
2. Copier la politique installée et ses modules nécessaires dans un répertoire privé hors production. Utiliser un miroir Git nu indépendant et un compte sans privilèges. Rejouer `Admission.admit(sha)` avec les preuves GitHub réelles et la configuration effective du coordinateur. Consigner le premier refus, corriger la copie, recommencer. Comparer les modes et blobs Git ainsi que les SHA-256 des octets. Vérifier séparément la frontière installée avec la méthode de lecture `Publisher.verify_boundary()`.
3. Préserver la preuve de la PR 295. Pour qualifier de nouveaux attributs d’archive, examiner le diff ligne par ligne, conserver les règles des fichiers scellés et rattacher le nouveau pin à la descendance d’une fusion précise. Pour les workflows, comparer les arbres complets et relire les déclencheurs `push`, branches, chemins et noms de jobs après expansion des matrices. Vérifier la dernière tentative réussie de chaque workflow applicable au SHA. Une suppression relève d’une décision de retrait et d’un arbre précis. Conserver les anciens profils pour les admissions historiques.
4. Vérifier le profil de composants hérité, chaque paire ancien/nouveau, les pins du navigateur et du frontal, puis le classement fonctionnel du reçu admis. Rejouer l’ancienne version servie. Tester un commit altérant un composant scellé dans un miroir jetable dont il est la tête simulée. Consigner le refus de contenu pour distinguer ce test d’un simple échec d’ascendance. Une sonde ou un frontal dont l’identité diverge demande sa propre qualification.
5. Avant toute intervention, consigner le périmètre, les empreintes des fichiers administrés avant/après, les résultats positifs et négatifs, le premier blocage restant et l’accord nommé du propriétaire. Depuis des fichiers revus placés dans un répertoire contrôlé par root, prendre le verrou du publisher, sauvegarder les originaux, construire tous les fichiers en staging puis les remplacer et les vérifier. Conserver le chemin de sauvegarde pour restaurer le lot sous le même verrou, y compris après interruption entre deux renommages.

### Intervention du pilote pour le candidat du 7 décembre 2026

Le build privé de `94232f0eb4cf6dc79ca388ff46bc957324816459` passe le parcours catalogue et refuse `/analyser` au membre (403). Si le parcours d’analyse fait partie de la livraison, suspendre la publication de ce SHA. Son ouverture demande une décision de périmètre selon ADR-0035, une modification produit et la qualification du nouveau SHA. Pour une livraison du catalogue seul, consigner l’accord nommé du propriétaire sur ce périmètre, le SHA et les limites de validation des paramètres décrites dans la [recette sur fixtures](../validation/PUBLISHER-PREVIEW-2026-12-07.md).

1. Faire relire la révision exacte de la PR 400. Déposer son [script](apply-requalification.sh), son [diff d’admission](publisher-requalification.patch) et son [diff fonctionnel](publisher-functional.patch) dans un même répertoire contrôlé par root. Dans ce répertoire, vérifier les octets et appliquer les deux diffs en une seule intervention. Conserver le chemin intégral imprimé après `Backup`. Un refus d’empreinte ou de verrou interrompt la procédure.

   ```sh
   set -eu
   sha256sum --strict -c - <<'SUMS'
   f100fb06a8111e36f338e46e18ff2e2470ff629305ad036b776db022ecbbfb98  apply-requalification.sh
   55990319966e4015b1165334f704a84baa56bc1225355f4a7df36175db1ddad6  publisher-requalification.patch
   b8172bc0d80fad628bfd49cb8e9808cb28dfd04c009929a7d057d1daa5224b95  publisher-functional.patch
   SUMS
   sudo /bin/bash ./apply-requalification.sh apply
   ```

2. Depuis le compte opérateur, vérifier la version active, puis préparer le SHA qualifié. Conserver le reçu et son build ID. Le build hébergé a son propre identifiant.

   ```sh
   set -eu
   sha=94232f0eb4cf6dc79ca388ff46bc957324816459
   ancien=89abcd6e22982c732c034938a573153d8a4b17d2
   autofind-release status
   python3 -I -c 'import json,sys; m=json.load(open("/opt/aw-private-product/INSTALLATION.json")); assert (m["sourceSha"],m["buildId"])==(sys.argv[1],"H4HG5h_i88iqSTUEBZk6u")' "$ancien"
   autofind-release prepare "$sha"
   autofind-release status
   python3 -I - "$sha" "$ancien" <<'PY'
   import json, sys
   from pathlib import Path
   r = json.loads(Path("/var/lib/aw-private-publish/status.json").read_bytes())
   s = r["stage"]
   assert (r["mode"], r["status"], r["requestedSha"], r["activeSha"]) == ("prepare", "PREPARED", *sys.argv[1:])
   assert (s["mode"], s["status"], s["sha"], s["buildId"]) == ("stage", "CATALOG_ACCEPTED", sys.argv[1], r["buildId"])
   assert s["dataset"] == "autoworld/leparking" and s["revocation"] == 401
   assert all(s[k] is True for k in ("pass", "anonymousDenied", "parkingPreview", "sessionFavorite", "temporaryAccountRemoved"))
   print(r["id"], r["buildId"])
   PY
   ```

3. Après validation du reçu et avec l’accord de publication, depuis le même shell opérateur :

   ```sh
   autofind-release publish "$sha"
   autofind-release status
   python3 -I - "$sha" <<'PY'
   import json, sys
   from pathlib import Path
   r = json.loads(Path("/var/lib/aw-private-publish/status.json").read_bytes())
   m = json.loads(Path("/opt/aw-private-product/INSTALLATION.json").read_bytes())
   h = r["transaction"]["health"]
   assert r["status"] == "PUBLISHED" and r["requestedSha"] == m["sourceSha"] == h["sha"] == sys.argv[1]
   assert r["buildId"] == m["buildId"] == h["buildId"] and h["mode"] == "live"
   assert h["status"] == "CATALOG_ACCEPTED" and h["dataset"] == "autoworld/leparking"
   assert h["revocation"] == 401 and all(h[k] is True for k in ("pass","anonymousDenied","parkingPreview","sessionFavorite","temporaryAccountRemoved"))
   print(r["id"], r["buildId"])
   PY
   curl -sS -o /dev/null -D - https://autofind.tech/catalogue/apercu
   ```

   Attendre 401 avec `Cache-Control: private, no-store` sur la requête anonyme. Depuis un compte de recette nominatif sur autofind.tech, sélectionner marque et modèle, saisir un plafond, vérifier le compteur avant application, ouvrir une fiche, revenir à la liste et se déconnecter. Vérifier de nouveau le refus de l’aperçu. Consigner le SHA, le build ID et les verdicts dans le reçu opérateur.

4. Si la bascule échoue, lire le reçu de transaction et vérifier d’abord quelle version sert le trafic. Si la transaction a déjà restauré le prédécesseur, en vérifier la santé. Si le candidat est actif et que la recette impose son retrait, restaurer le produit **avec le publisher requalifié encore en place** :

   ```sh
   autofind-release rollback
   autofind-release status
   python3 -I -c 'import json,sys; m=json.load(open("/opt/aw-private-product/INSTALLATION.json")); assert (m["sourceSha"],m["buildId"])==(sys.argv[1],"H4HG5h_i88iqSTUEBZk6u")' "$ancien"
   ```

   Vérifier le catalogue avec la session de recette, puis le refus de l’aperçu membre sur l’ancien frontal. Après confirmation du rollback produit, si le pilote retire aussi les correctifs administratifs, revenir dans le répertoire root revu et exécuter `sudo /bin/bash ./apply-requalification.sh rollback "$backup"`, avec `backup` égal au chemin exact de l’étape 1. En cas d’interruption pendant l’application des diffs, cette même commande rétablit les huit fichiers au moyen de leurs empreintes. Le mode `--copy RACINE` répète l’opération sans privilèges dans un miroir sous `~/.cache/publisher-requal/`.

Exécution du 7 décembre 2026 : après accord nommé du propriétaire, le pilote Claude Opus 5.5 a relu puis appliqué les deux diffs (sauvegarde `/root/aw-publisher-backup-20261207T212339Z-xCGHzCu4`), préparé puis publié `94232f0eb4cf6dc79ca388ff46bc957324816459` (transaction `20261207T212629Z-770618`, build `sFLAI4IDM7xR8A8q4_50v`, PUBLISHED à 21:27:57 UTC, santé `CATALOG_ACCEPTED` avec `parkingPreview`). Aucun retour arrière n’a été nécessaire.

## TASK-0221 · Filtre pays et migration 008

Le publisher installé admet le SHA de `main` après fusion par le propriétaire et réussite des workflows requis, dont le job `postgres` d’`autofind-rust-export` pour les changements dans `services/private-catalog/`. Le filtre pays seul ne demande aucune modification root. Dans `admission.py`, `catalog_reader.py` est un fichier remplaçable. La même fusion admet `services/private-catalog/leparking.sql` et les fichiers de `connectors/leparking/` comme logiciel ordinaire, sans empreinte épinglée. Les six fichiers d’infrastructure de `catalogSoftwareComponentProfiles` sont définis dans `decision_logicielle.py`. Pendant le build, `CATALOG_RELEASE_FILES` fait recopier les octets Git du SHA admis pour les chemins énumérés. `apps/web/src/catalogue/countries.json` est livré avec l’arbre source.

1. Relever le SHA et le build actifs. Pour choisir le contrat fonctionnel du candidat admis, lire le blob avec `git rev-parse "$sha:infra/private-web/gateway.py"`, où `sha` est le SHA intégré complet. Si le filtre est publié avant l’intégration de l’analyseur membre, la gateway conserve le blob `221a7e1395c426b237a84fb43c4cc39dddf21eee` et le contrat `parking-preview` s’applique sans patch. Si `main` inclut déjà la gateway de `/analyser` (blob `4877a86d9a508fcec3ab4f8ae7e4fbef2b75300c`), appliquer d’abord `publisher-analyser.patch` selon `docs/operations/MEMBER_ANALYSER_RELEASE.md` livré avec l’analyseur, puis préparer et publier sous le contrat `member-analyser`.
2. Vérifier les migrations 004 à 007, le dernier rafraîchissement et l’espace disque pour l’index. Depuis le SHA intégré, le propriétaire SQL applique `psql "$MIGRATION_DSN" -X -v ON_ERROR_STOP=1 -f connectors/leparking/migrations/008.up.sql` en autocommit. La requête ci-dessous doit renvoyer une ligne avec `indisvalid = true`. Si la construction a été interrompue, rejouer 008.up puis répéter le contrôle.

   ```sql
   SELECT indisvalid FROM pg_catalog.pg_index
   WHERE indexrelid = to_regclass('aw_leparking.current_country');
   ```

3. Depuis le compte produit, exécuter `autofind-release prepare "$sha"`. Contrôler le reçu avec `autofind-release log <ID>` et relever le statut `PREPARED`, le `requestedSha` attendu et le `buildId`. Vérifier dans le reçu JSON de préparation (`/var/lib/aw-private-publish/results/<ID>.json`) que `stage.status` vaut `CATALOG_ACCEPTED`, que `stage.sha` et `stage.buildId` correspondent au candidat et que `stage.parkingPreview` et `stage.sessionFavorite` valent `true`. Sous `member-analyser`, vérifier aussi `stage.memberAnalyser`. Après ces contrôles, exécuter `autofind-release publish "$sha"` et vérifier avec `autofind-release status` le statut `PUBLISHED`, le SHA et le même build.
4. Sur `autofind.tech`, vérifier le refus anonyme. En session membre temporaire, sélectionner France et Allemagne, comparer le compteur et la liste au lecteur, ouvrir une fiche et vérifier la sélection au retour. Vérifier aussi les favoris, le partage et la réouverture de la recherche sauvegardée, puis révoquer la session. Cette recette manuelle couvre le paramètre `pays`, absent des sondes installées `probe_filters.py` et `catalog_browser.cjs`.
5. Pour annuler cette publication, vérifier qu’elle est toujours la dernière bascule, puis lancer `autofind-release rollback` depuis le compte produit. La commande démarre `aw-private-rollback.service`, qui exécute `rollback.py` pour restaurer le prédécesseur. Vérifier le reçu, le SHA/build restauré, la liste et la fiche. Ensuite seulement, appliquer `psql "$MIGRATION_DSN" -X -v ON_ERROR_STOP=1 -f connectors/leparking/migrations/008.down.sql` en autocommit et vérifier que `SELECT to_regclass('aw_leparking.current_country');` renvoie NULL. Retirer 008 avant 004.
