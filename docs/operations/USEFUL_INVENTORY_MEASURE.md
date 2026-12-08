# Mesure ponctuelle du stock utile Le Parking

Le pilote est autorisé à mesurer une fois les agrégats de `src_leparking_fr`, après revue de TASK-0204. Le rapport indique les permissions effectives dans `permissions`. Le profil libpq impose la base `autoworld` et vérifie que le login de session correspond au rôle du profil.

| Droits de lecture | Ce que le pilote pourra interpréter |
| --- | --- |
| Minimal, prévu par [PRIVATE_CATALOG_RELEASE](PRIVATE_CATALOG_RELEASE.md) (`USAGE` sur `aw_leparking`, `SELECT` sur `catalog_current` et `catalog_choices`) | Population, exclusions, couverture des champs projetés dont le montant structuré `priceEur`, photos admises et fraîcheur des offres. Pour **100 % des offres**, `price` vérifié et `currency` valent `unavailable` et les sightings valent `unknown`. Les intentions qui atteignent le critère de prix donnent `price_unverifiable` (un rejet pays peut le précéder). Les photos brutes et anomalies restent inconnues, le retard de rafraîchissement, le plan et sa part de segments plafonnés sont `unavailable`. |
| Complet, avec le rôle dédié `aw_inventory_measure` | Vérification du prix et de la devise, photos brutes et anomalies sur les observations alignées, présence dans le dernier run complet, retard de matérialisation, couverture mensuelle du plan et segments plafonnés. Le rapport distingue les données absentes, désalignées ou indisponibles. |

## Rôle dédié

Le pilote travaille depuis la racine du checkout revu, après accord du propriétaire pour cette intervention unique. Chaque bloc Bash démarre dans un shell neuf. Le conteneur par défaut est celui du catalogue, le banc qualifie chaque commande SQL avec `PG_CONTAINER` fixé au conteneur jetable. Le point d’entrée du lecteur est `127.0.0.1:32782/autoworld`.

### 0. Pré-contrôle global en lecture seule


```bash
(
set -euo pipefail
pgadmin=(docker exec -i "${PG_CONTAINER:-autofind-prod-postgres-1}" sh -c 'PGPASSWORD="${POSTGRES_PASSWORD:?mot de passe administrateur absent du conteneur}" exec psql "$@"' sh -Xw -v ON_ERROR_STOP=1 -U aw_bootstrap -d autoworld)
(( ${#pgadmin[@]} )) || exit 1
"${pgadmin[@]}" <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT version(), session_user, current_database(), pg_conf_load_time();
SELECT name,setting,unit,pending_restart FROM pg_settings WHERE name IN
 ('log_statement','log_min_duration_statement','log_min_duration_sample','log_transaction_sample_rate',
  'log_min_error_statement','password_encryption','shared_preload_libraries','hash_mem_multiplier') ORDER BY name;
SELECT datname, datallowconn, ARRAY(SELECT privilege_type FROM
 aclexplode(coalesce(datacl,acldefault('d',datdba))) WHERE grantee=0 ORDER BY 1) AS public_acl
 FROM pg_database ORDER BY datname;
SELECT rolname,rolsuper,rolcanlogin,rolconnlimit,rolvaliduntil FROM pg_roles
 WHERE rolname IN ('aw_bootstrap','aw_inventory_measure');
SELECT a.datname,a.usename,r.rolsuper,a.client_addr,a.state,t.ssl
 FROM pg_stat_activity a LEFT JOIN pg_roles r ON r.oid=a.usesysid
 LEFT JOIN pg_stat_ssl t USING(pid) WHERE a.backend_type='client backend'
 ORDER BY a.datname,a.usename;
SELECT rule_number,file_name,line_number,type,database,user_name,address,netmask,auth_method,error
 FROM pg_hba_file_rules ORDER BY rule_number NULLS FIRST;
SELECT reltuples AS offres_estimees, n_live_tup, last_analyze, last_autoanalyze, n_mod_since_analyze,
 greatest(reltuples::bigint,n_live_tup) AS offres_retenues,
 pg_total_relation_size('aw_leparking.observation') AS observation_octets
 FROM pg_class JOIN pg_stat_all_tables ON relid=oid
 WHERE oid='aw_leparking.catalog_current'::regclass;
DO $$ BEGIN
 IF current_setting('server_version_num')::int / 10000 <> 17 OR NOT (current_setting('log_statement') = 'none'
     AND current_setting('log_min_duration_statement') = '-1'
     AND current_setting('log_min_duration_sample') = '-1'
     AND current_setting('log_transaction_sample_rate')::numeric = 0
     AND current_setting('password_encryption') = 'scram-sha-256')
 OR current_database() <> 'autoworld' OR session_user <> 'aw_bootstrap'
 OR NOT (SELECT rolsuper FROM pg_roles WHERE rolname=session_user)
 OR EXISTS (SELECT FROM pg_roles WHERE rolname='aw_inventory_measure')
 OR EXISTS (SELECT FROM pg_hba_file_rules WHERE error IS NOT NULL)
 -- pg_hba_file_rules lit le fichier sur disque : il doit être celui que le serveur a chargé.
 OR EXISTS (SELECT FROM (SELECT DISTINCT file_name FROM pg_hba_file_rules) f
   WHERE (pg_stat_file(f.file_name)).modification > pg_conf_load_time())
 OR NOT EXISTS (SELECT FROM pg_class JOIN pg_stat_all_tables ON relid=oid
   WHERE oid='aw_leparking.catalog_current'::regclass AND reltuples >= 0
   AND greatest(reltuples::bigint,n_live_tup) <= 850075)
 OR pg_total_relation_size('aw_leparking.observation') > 3355443200
 THEN RAISE EXCEPTION 'Pré-contrôle refusé : suspendre la mesure'; END IF;
END $$;
-- Le pont Docker peut présenter une adresse différente de 127.0.0.1.
DO $$
DECLARE
 rule record;
 covered boolean := false;
BEGIN
 FOR rule IN SELECT * FROM pg_hba_file_rules WHERE type IN ('host','hostnossl','hostnogssenc') LOOP
  -- Une règle complexe peut correspondre même sans mention littérale de la cible.
  CONTINUE WHEN NOT EXISTS (SELECT FROM unnest(rule.database) d
    WHERE d IN ('all',current_database(),'sameuser','samegroup','samerole') OR d ~ '^[/+@]');
  CONTINUE WHEN NOT EXISTS (SELECT FROM unnest(rule.user_name) u
    WHERE u IN ('all','aw_inventory_measure') OR u ~ '^[/+@]');
  IF rule.auth_method IS DISTINCT FROM 'scram-sha-256' THEN
   RAISE EXCEPTION 'Méthode HBA incompatible, règle %', rule.rule_number;
  END IF;
  IF rule.address='all' AND rule.database && ARRAY['all',current_database()::text]
     AND rule.user_name && ARRAY['all','aw_inventory_measure'] THEN covered := true; END IF;
 END LOOP;
 IF NOT covered THEN RAISE EXCEPTION 'Couverture SCRAM du pont Docker à qualifier'; END IF;
END $$;
ROLLBACK;
SQL
)
```

Continuer uniquement si **toutes** les conditions suivantes sont remplies.

- PostgreSQL 17 sur `autoworld`, administrateur `aw_bootstrap` superutilisateur. Pour une installation initiale, rôle dédié absent, aucune session dédiée. Si le rôle existe, identifier l’intervention précédente et terminer son retrait avant un nouveau cycle.
- Journaux et chiffrement conformes aux tests SQL ci-dessus, aucune extension d’audit, trace cliente ou journal externe susceptible d’enregistrer le vérificateur. En cas de doute, arrêter et demander au propriétaire.
- ACL de production d’`autoworld` conformes à `infra/postgres-init.sh`. Sur les autres bases ouvertes, aucun CONNECT de PUBLIC, hormis les deux bases visées par D1 avant son application.
- Le point d’entrée hôte est connu, mais l’adresse source après passage par le pont Docker peut varier. Le bloc exige SCRAM pour toutes les règles TCP potentiellement applicables au profil sans TLS, quelle que soit leur adresse, même si une règle précédente les masque. Il exige aussi une règle SCRAM explicite couvrant toute adresse pour cette base et ce login. Confirmer que les fichiers correspondent à la configuration chargée depuis `pg_conf_load_time()`. Le contrôle fonctionne quand le lecteur est déconnecté.
- Vérifier que les statistiques représentent le dernier rafraîchissement. Retenir la plus grande estimation entre `reltuples` et `n_live_tup`. Suspendre au-delà de 850 075 offres estimées ou de 3 355 443 200 octets (3,125 Gio) pour `observation`, index et TOAST compris, ou si les statistiques sont incertaines. Réserver cinq minutes hors rafraîchissement horaire et hors pointe du catalogue.

### D1. Décision distincte du propriétaire avant installation

Demande au propriétaire : autoriser le retrait du droit partagé de **nouvelle connexion** à `postgres` et `template1`. Initdb accorde CONNECT à PUBLIC sur ces deux bases. Le bootstrap restreint uniquement `autoworld` et son schéma public. Sans D1, le contrôle transactionnel de `role.sql` refuse l’installation. D1 touche tous les logins qui dépendent de ce droit partagé, y compris les futures tâches de maintenance. Les droits explicites restent applicables. `aw_bootstrap` est superutilisateur et la sonde `pg_isready --username=aw_bootstrap --dbname=autoworld` reste opérationnelle.

Vérifier que les deux droits proviennent bien de PUBLIC avant la première application, qu’aucun consommateur non superutilisateur n’en dépend et qu’aucune session non superutilisateur n’y est ouverte. **Exécuter le bloc suivant seulement si D1 a été acceptée.**

```bash
(
set -euo pipefail
pgadmin=(docker exec -i "${PG_CONTAINER:-autofind-prod-postgres-1}" sh -c 'PGPASSWORD="${POSTGRES_PASSWORD:?mot de passe administrateur absent du conteneur}" exec psql "$@"' sh -Xw -v ON_ERROR_STOP=1 -U aw_bootstrap -d autoworld)
(( ${#pgadmin[@]} )) || exit 1
"${pgadmin[@]}" <<'SQL'
BEGIN;
DO $$ BEGIN
 IF EXISTS (SELECT FROM pg_stat_activity a JOIN pg_roles r ON r.oid=a.usesysid
   WHERE datname IN ('postgres','template1') AND NOT rolsuper)
 THEN RAISE EXCEPTION 'Session non superutilisateur sur une base visée'; END IF;
END $$;
REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC;
COMMIT;
SQL
)
```

### 1. Installer le rôle

Les droits portent sur les seules colonnes lues de neuf relations. Le serveur fixe l’échéance du mot de passe à 24 heures. Le script refuse une échéance infinie ou hors fenêtre et annule l’installation en cas de droit supplémentaire.

```bash
(
set -euo pipefail
pgadmin=(docker exec -i "${PG_CONTAINER:-autofind-prod-postgres-1}" sh -c 'PGPASSWORD="${POSTGRES_PASSWORD:?mot de passe administrateur absent du conteneur}" exec psql "$@"' sh -Xw -v ON_ERROR_STOP=1 -U aw_bootstrap -d autoworld)
(( ${#pgadmin[@]} )) || exit 1
expiry=$("${pgadmin[@]}" -Atc "SELECT to_char((now() + interval '24 hours') AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US') || ' UTC'")
"${pgadmin[@]}" -v valid_until="$expiry" < scripts/ops/inventory-measure/role.sql
)
```

### 2. Définir le mot de passe

Générer dans le gestionnaire un secret aléatoire ASCII correspondant à `^[A-Za-z0-9]{32,}$`. Saisir le même secret aux deux invites masquées. Les contrôles et la méta-commande tournent dans la même session. Sur refus, arrêter et demander au propriétaire. Le pilote gèle les changements de configuration pendant cette manipulation.

```bash
(
set -euo pipefail
pgadmin=(docker exec -it "${PG_CONTAINER:-autofind-prod-postgres-1}" sh -c 'PGPASSWORD="${POSTGRES_PASSWORD:?mot de passe administrateur absent du conteneur}" exec psql "$@"' sh -Xw -v ON_ERROR_STOP=1 -U aw_bootstrap -d autoworld)
(( ${#pgadmin[@]} )) || exit 1
"${pgadmin[@]}" -c "DO \$\$ BEGIN IF NOT (current_setting('log_statement') = 'none'
     AND current_setting('log_min_duration_statement') = '-1'
     AND current_setting('log_min_duration_sample') = '-1'
     AND current_setting('log_transaction_sample_rate')::numeric = 0
     AND current_setting('password_encryption') = 'scram-sha-256')
 THEN RAISE EXCEPTION 'Journalisation ou chiffrement incompatible'; END IF; END \$\$" \
  -c 'SET log_min_error_statement=panic' -c '\password aw_inventory_measure'
)
```

### 3. Installer le credential

Le shell root crée le fichier exclusivement. Une présence préalable impose de vérifier son origine. La locale C fixe la sémantique ASCII du contrôle. Si le déploiement exige TLS, qualifier le trajet et configurer `verify-full` avec une identité serveur vérifiable avant de continuer.

```bash
(
set -euo pipefail
sudo bash -c '
  set -euo pipefail
  set +x
  export LC_ALL=C
  umask 077
  set -C
  conf=/etc/aw-private-web/inventory-measure.conf
  IFS= read -rs -p "Mot de passe du rôle dédié : " pw </dev/tty
  printf "\n" >/dev/tty
  [[ $pw =~ ^[A-Za-z0-9]{32,}$ ]] || { echo "Format du secret refusé" >&2; exit 1; }
  printf "[aw_inventory_measure]\nhost=127.0.0.1\nport=32782\ndbname=autoworld\nuser=aw_inventory_measure\npassword=%s\nsslmode=disable\n" "$pw" > "$conf"
  chown root:root "$conf"
  [[ $(stat -c "%U:%G %a" "$conf") == "root:root 600" ]]
  echo credential_installed
'
)
```

### 4. Préparer et mesurer

Préparer Node 22.23.2, pnpm 10.15.0 et le registre compilé.

```bash
(
set -euo pipefail
pnpm install --frozen-lockfile
pnpm --filter @auto-world/source-registry... build
)
```

Le même bloc attend le succès du pré-démarrage et de la vérification du montage, puis lance la mesure. Seul un succès imprime le chemin du rapport privé.

```bash
(
set -euo pipefail
P=(--quiet --pipe --wait --collect --expand-environment=no
  -p DynamicUser=yes -p ProtectSystem=strict -p ProtectHome=tmpfs
  -p "BindReadOnlyPaths=$PWD:/opt/aw-inventory-measure"
  -p WorkingDirectory=/opt/aw-inventory-measure
  -p 'ExecStartPre=/usr/bin/cmp -s packages/source-registry/data/private-catalog/src_leparking_fr.json /opt/aw-private-product/packages/source-registry/data/private-catalog/src_leparking_fr.json'
  -p 'ExecStartPre=/usr/bin/cmp -s packages/source-registry/bin/leparking-catalog-grant.mjs /opt/aw-private-product/packages/source-registry/bin/leparking-catalog-grant.mjs'
  -p LoadCredential=pg_service.conf:/etc/aw-private-web/inventory-measure.conf
  -p IPAddressDeny=any -p IPAddressAllow=localhost
  -p 'RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6'
  -p UMask=0077 -p RuntimeMaxSec=420 -p MemoryMax=1G)
(( ${#P[@]} )) || exit 1
sudo systemd-run "${P[@]}" --unit=aw-useful-inventory-check /bin/sh -ec '
  mountpoint -q /opt/aw-inventory-measure
  test -r "$CREDENTIALS_DIRECTORY/pg_service.conf"
  test -r packages/source-registry/data/private-catalog/src_leparking_fr.json
  test -x /usr/bin/python3
  /opt/aw-private-node/bin/node --import ./scripts/useful-inventory-leparking.mjs --import ./packages/source-registry/bin/leparking-catalog-grant.mjs -e ""
  echo sandbox_ok'
umask 077
report=$(mktemp "$HOME/stock-leparking-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX.json")
(( ${#P[@]} )) || exit 1
sudo systemd-run "${P[@]}" --unit=aw-useful-inventory-measure \
  /bin/sh -c 'PGSERVICEFILE="$CREDENTIALS_DIRECTORY/pg_service.conf" exec /opt/aw-private-node/bin/node scripts/useful-inventory-leparking.mjs' >"$report" || { rm -f -- "$report"; exit 1; }
node -e '
  const r = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
  const expected = ["catalogue","catalog_refresh_metrics","run","page","observation","brand_plan","country_plan","segment"];
  if (r.source !== "src_leparking_fr" || !expected.every(key => r.permissions[key] === true)) process.exit(1);
' "$report" || { rm -f -- "$report"; exit 1; }
printf '%s\n' "$report"
)
```

Pour interrompre une mesure en cours, utiliser `sudo systemctl stop aw-useful-inventory-measure.service`. Le JSON arrive après rollback. L’instant UTC à six décimales, `durationMs`, `counts.inputRecords` et `registryRevision` identifient le passage.

### 5. Retirer le credential et le rôle, y compris après un échec

Attendre la fin des deux unités. Une unité collectée est inactive. Sur état transitoire persistant ou erreur du gestionnaire, suspendre et diagnostiquer.

```bash
(
set -euo pipefail
for unit in aw-useful-inventory-check.service aw-useful-inventory-measure.service; do
  for ((i=0; i<30; i++)); do
    state=$(systemctl show -p ActiveState --value "$unit")
    case "$state" in inactive|failed) break;; esac
    sleep 1
  done
  [[ $state == inactive || $state == failed ]] || { echo "$unit : $state" >&2; exit 1; }
done
)
```

Supprimer le fichier dans une étape indépendante du SQL, y compris s’il a déjà été supprimé.

```bash
(
set -euo pipefail
sudo bash -c '
  set -euo pipefail
  conf=/etc/aw-private-web/inventory-measure.conf
  rm -f -- "$conf"
  [[ ! -e $conf && ! -L $conf ]]
  echo credential_removed
'
)
```

Retirer les ACL et le rôle. Une session ouverte ou une dépendance imprévue annule la transaction. Traiter le diagnostic puis rejouer. Exiger la confirmation finale.

```bash
(
set -euo pipefail
pgadmin=(docker exec -i "${PG_CONTAINER:-autofind-prod-postgres-1}" sh -c 'PGPASSWORD="${POSTGRES_PASSWORD:?mot de passe administrateur absent du conteneur}" exec psql "$@"' sh -Xw -v ON_ERROR_STOP=1 -U aw_bootstrap -d autoworld)
(( ${#pgadmin[@]} )) || exit 1
role_oid=$("${pgadmin[@]}" -Atc "SELECT oid FROM pg_authid WHERE rolname='aw_inventory_measure'")
"${pgadmin[@]}" < scripts/ops/inventory-measure/revoke.sql
"${pgadmin[@]}" -v role_oid="${role_oid:-0}" <<'SQL'
SELECT EXISTS (SELECT FROM pg_authid WHERE rolname='aw_inventory_measure')
 OR EXISTS (SELECT FROM pg_stat_activity WHERE usesysid=:'role_oid'::oid) AS residual \gset
\if :residual
 DO $$ BEGIN RAISE EXCEPTION 'Rôle ou session encore présent'; END $$;
\endif
\echo role_and_sessions_removed
SQL
)
```

### Retour arrière facultatif de D1

Sur décision du propriétaire, après retrait du rôle et seulement pour restaurer les deux CONNECT présents à l’origine :

```bash
(
set -euo pipefail
pgadmin=(docker exec -i "${PG_CONTAINER:-autofind-prod-postgres-1}" sh -c 'PGPASSWORD="${POSTGRES_PASSWORD:?mot de passe administrateur absent du conteneur}" exec psql "$@"' sh -Xw -v ON_ERROR_STOP=1 -U aw_bootstrap -d autoworld)
(( ${#pgadmin[@]} )) || exit 1
"${pgadmin[@]}" <<'SQL'
BEGIN;
DO $$ BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='aw_inventory_measure')
 THEN RAISE EXCEPTION 'Retirer le rôle avant le retour arrière de D1'; END IF;
END $$;
GRANT CONNECT ON DATABASE postgres, template1 TO PUBLIC;
COMMIT;
SQL
)
```

## Coût et portée

Le banc à une photo par observation a traité 850 000 offres avec le rôle dédié et 655 Mio d’observations. Les deux passages ont pris 25,69 et 28,18 s, dont 4,99 et 4,91 s pour le premier FETCH. Chacun a écrit 351 587 961 octets temporaires. Le plafond de 850 075 correspond à la plus grande estimation observée sur ces 850 000 offres. Le banc à seize photos ci-dessous justifie le plafond distinct en octets. Le cumul des deux plafonds reste non mesuré. [Qualification du pré-contrôle](../validation/TASK-0204.md#pré-contrôle-du-7-décembre-2026).

Sur le banc antérieur avec **1 CPU et 768 Mio** pour PostgreSQL 17.12, sur 500 000 offres et 1,5 million d’observations, la mesure complète optimisée a pris **21,56 à 32,11 s** selon la lecture concurrente, dont au plus **6,17 s** pour le plus long FETCH. Deux fichiers temporaires ont totalisé **48,13 Mo**. Sur le même jeu, l’ancien SQL a dépassé le délai de 15 s. En relevant ce seul délai sur le témoin jetable, le passage a pris 184,52 s, avec un FETCH de 47,37 s et 71,82 Mo temporaires. Tous les agrégats sont identiques. [Banc, sondes et limites](../validation/TASK-0204.md#revue-2-et-corrections).

La mesure partage le CPU, la mémoire et les E/S du catalogue. Le p95 d’une page indexée de 40 offres est passé de 0,86 à 6,05 ms pendant le passage optimisé. Sur une sonde qui compte les offres par prix, le p95 est passé de 190,78 à 205,89 ms. Sur le banc indépendant de revue avec l’ancien plan, le passage complet durait 130 à 224 s, le plus long FETCH 3 à 7,6 s et les fichiers temporaires totalisaient 133 Mo. Le p95 de sa sonde catalogue passait de 207 à 300 ms. L’extrapolation vers 650 000 offres risquait alors de dépasser la transaction de cinq minutes. Les distributions et les caches peuvent modifier le plan et les délais. Respecter les seuils de l’étape 0 et différer la mesure en cas de charge, même sous ces seuils.

Au niveau minimal, deux parcours de `catalog_current` comptent les exclusions et les offres qualifiées. Au niveau complet, la vue de métriques ajoute les maxima de dernière observation de `listing` et de la projection et le compte de `catalog_choices`. L’outil réduit les photos à leur cardinalité avant le rapprochement. Le plan du banc complet, avec `work_mem=32MB` local à la transaction (budget **par opération**), balaie `listing` et `observation` une fois pour l’enrichissement, puis rapproche les offres par hachage. Avec `hash_mem_multiplier=2`, chaque hachage dispose d’un budget nominal de 64 Mio. Sur le banc à une photo, le plus gros nœud Hash a utilisé 62 190 Kio et le HashAggregate a culminé à 79 921 Kio (78 Mio). Plusieurs opérations peuvent coexister. Les présences dans le dernier run demandent en plus la lecture des clés d’observation de ses pages. Le plan mensuel reste lu séparément.

Lots de 512, sans worker parallèle pour les requêtes de mesure. Connexion limitée à 3 s, attente de verrou à 1 s, instruction et inactivité transactionnelle à 15 s, transaction entière à 5 minutes. Exécuter uniquement hors rafraîchissement horaire. En cas d’échec, conserver le code et laisser le pilote statuer avant toute nouvelle mesure.

## Interprétation

- `catalog_current` a un index unique par identifiant. Les deux égalités du protocole s’appliquent, sans répétitions de publication dans cette projection. Les motifs d’exclusion sont exclusifs, dans l’ordre identité, lien non éligible, observation avant autorisation, future, puis hors rétention. Les bornes de dernière observation sont inclusives. La borne de fin du droit est exclusive.
- `priceEur` compte les montants structurés de la projection. `price` exige aussi une devise EUR vérifiée sur l’observation courante (centimes pour les intentions). Un montant étiqueté EUR ne devient jamais un montant USD. Pays brut et pays de vente au format ISO2 ont des compteurs distincts. La puissance exige une valeur accompagnée d’une unité dans `engine`. Les champs CO₂, masse, première immatriculation, origine douanière et montants de coût sont structurellement absents. Les dix scénarios gardent leurs contraintes et leurs premiers motifs de rejet.
- `missing` signifie champ absent, `invalid` champ présent mais inutilisable, `unavailable` mesure inaccessible. Les quatre états (avec `valid`) couvrent le dénominateur de chaque champ. La devise, les références photo avant filtrage et les anomalies proviennent de `catalogue`, pour le même identifiant, la même dernière observation et le même prix que la projection. Une actualisation plus récente les rend indisponibles. L’identité de page n’est pas matérialisée. La comparaison photo porte sur les références brutes et les références retenues par 004 (y compris sa limite de 200) sur le sous-ensemble aligné. `admittedReferences` compte aussi les références affichables du reste des offres qualifiées.
- Les groupes de marque et de site vendeur utilisent des alias locaux au rapport. Ils permettent de comparer les couvertures sans publier de texte tiers. Leur numérotation dépend de l’ordre du parcours. La cellule `small` peut contenir une seule offre et son effectif se déduit par différence avec le total. Cette divulgation d’effectif sans identité est acceptée. Chaque groupe site ou segment pays/marque de moins de cinq offres rejoint `small` dans sa dimension. Les effectifs et tous les compteurs de champs y sont additionnés. Une annonce du dernier run est une offre observée sur une page de ce run à l’instant de mesure. Seuls les runs de statut `complete` sont retenus, par début décroissant. En l’absence de run complet lisible, la présence reste inconnue. Une offre non revue mais encore sous rétention n’est pas un retrait constaté.
- Le plan couvre le mois UTC de mesure. Les attendus de marque et pays sont des comptes de facettes ; ne pas les additionner entre niveaux. La couverture des pays compte les couples marque/pays ciblés et ceux dont le plan pays existe. La part plafonnée prend toutes les lignes de segment du mois, parents compris. Le retard de matérialisation est l’écart entre les maxima de collecte et de projection dans la vue de suivi, distinct de l’âge de première découverte, dernière observation et publication. L’heure de première immatriculation et le nombre de véhicules résolus restent inconnus.
- Le rôle du catalogue a besoin de lire `catalog_current`. La migration 005 donne le SELECT sur les métriques à `aw_leparking_reader`, un rôle distinct. Les permissions auxiliaires effectives du lecteur courant figurent dans `permissions`. En l’absence de SELECT sur une relation auxiliaire, sa mesure reste indisponible. La mesure utilise le même login durant toute la transaction. Les agrégats ne constituent pas une référence de couverture réelle avant l’exécution du pilote.

## Répéter la qualification sur données synthétiques

Après la préparation des dépendances ci-dessus, avec Docker disponible :

```sh
node --test tests/useful-inventory-baseline.test.mjs
node --test tests/useful-inventory-leparking.postgres.mjs
```

Le second test utilise l’image PostgreSQL 17 épinglée, un socket dans un répertoire privé, un réseau désactivé et les migrations 001 à 007. Seul le PostgreSQL jetable reçoit les écritures de préparation.
