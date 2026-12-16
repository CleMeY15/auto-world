# Mesure ponctuelle du stock utile Le Parking

La mesure du 7 décembre est close. Le lot A du 16 décembre qualifie l’outil sur des données synthétiques. Le lot B exige l’intégration, la revue indépendante et l’accord nommé du propriétaire pour installer le rôle modifié, mesurer les agrégats de `src_leparking_fr` puis retirer le rôle. Le rapport indique les permissions effectives dans `permissions`. Le profil libpq impose la base `autoworld` et vérifie que le login de session correspond au rôle du profil.

| Droits de lecture | Ce que le pilote pourra interpréter |
| --- | --- |
| Minimal, prévu par [PRIVATE_CATALOG_RELEASE](PRIVATE_CATALOG_RELEASE.md) (`USAGE` sur `aw_leparking`, `SELECT` sur `catalog_current` et `catalog_choices`) | Population, exclusions, couverture des champs projetés dont le montant structuré `priceEur`, photos admises et fraîcheur des offres. Pour **100 % des offres**, `price` vérifié et `currency` valent `unavailable` et les trois rubriques `sightings`, `withdrawals` et `priceChanges` valent `unavailable`. Les intentions qui atteignent le critère de prix donnent `price_unverifiable` (un rejet pays peut le précéder). Les photos brutes et anomalies restent inconnues, le retard de rafraîchissement, le plan et sa part de segments plafonnés sont `unavailable`. |
| Complet, avec le rôle dédié `aw_inventory_measure` | Vérification du prix et de la devise, photos brutes et anomalies sur les observations alignées, présence dans le dernier cycle complet, retraits par âge, variations de prix, retard de matérialisation, couverture mensuelle du plan et segments plafonnés. Le rapport distingue les données absentes, désalignées ou indisponibles. |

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
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '1s';
SELECT count(*) AS offres FROM aw_leparking.catalog_current \gset
SELECT count(*) AS observations, pg_total_relation_size('aw_leparking.observation') AS octets
 FROM aw_leparking.observation \gset
\echo offres=:offres observations=:observations octets=:octets
SELECT :offres <= 2100000 AND :observations <= 6300000 AND :octets <= 4300000000 AS volume_ok \gset
\if :volume_ok
\else
 DO $$ BEGIN RAISE EXCEPTION 'Pré-contrôle refusé : volume hors qualification'; END $$;
\endif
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
- Le bloc compte les lignes dans un même instantané, avec 15 s par instruction. Suspendre au-delà de 2 100 000 offres projetées, de 6 300 000 observations ou de 4 300 000 000 octets pour `observation`, index et TOAST compris. Préférer un créneau de cinq minutes hors pointe. Un rafraîchissement intermédiaire ne nécessite plus de rejouer le bloc. Le lecteur contrôle lui-même les plafonds avant ses curseurs à l’étape 4.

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

Les droits portent sur les seules colonnes lues de dix relations. Par rapport au 7 décembre, le rôle perd tout accès à `run` et à `page.run_id`. Il gagne `sweep(id,status,finished_at)`, `listing(source_id,source_listing_id,page_id,sweep_cycle,withdrawn_at)` ainsi que `observation(price_eur,currency)`. La devise contrôle la comparabilité des deux montants. Ces droits permettent au login de rapprocher des lignes individuelles en SQL. Seuls les agrégats de l’outil sont destinés au rapport. L’audit des privilèges effectifs reste bloquant, y compris pour un rôle résiduel aux anciens droits. Utiliser la procédure de retrait de la révision installée avant de changer de version. Le serveur fixe l’échéance du mot de passe à 24 heures. Le script refuse une échéance infinie ou hors fenêtre et annule l’installation en cas de droit supplémentaire.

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
  const expected = ["catalogue","catalog_refresh_metrics","sweep","listing.sightings","listing.withdrawals","listing.history","page","observation","brand_plan","country_plan","segment"];
  if (r.schemaVersion !== 1 || r.source !== "src_leparking_fr" || !expected.every(key => r.permissions[key] === true)) process.exit(1);
' "$report" || { rm -f -- "$report"; exit 1; }
printf '%s\n' "$report"
)
```

Le lecteur contrôle le nombre d’offres y compris les exclusions. Avec les droits sur `observation`, il contrôle aussi sa taille physique puis son nombre de lignes. Les tests de présence de la première ligne excédentaire utilisent l’instantané `REPEATABLE READ` de la mesure. La taille physique reflète les fichiers au moment du contrôle et peut inclure des écritures plus récentes. L’égalité est admise. Sur `inventory_volume_exceeded`, aucun rapport n’est publié. Passer à l’étape 5 et demander une nouvelle qualification au pilote avant toute hausse des plafonds.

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

### Bancs historiques du 7 décembre

Le banc à une photo par observation a traité 850 000 offres avec le rôle dédié et 655 Mio d’observations. Les deux passages ont pris 25,69 et 28,18 s, dont 4,99 et 4,91 s pour le premier FETCH. Chacun a écrit 351 587 961 octets temporaires. L’ancien plafond de 850 075 correspond à la plus grande estimation observée sur ces 850 000 offres. La qualification de ces anciens seuils ne s’étend pas au nouveau plan de lecture. [Qualification du pré-contrôle](../validation/TASK-0204.md#pré-contrôle-du-7-décembre-2026).

Sur le banc antérieur avec **1 CPU et 768 Mio** pour PostgreSQL 17.12, sur 500 000 offres et 1,5 million d’observations, la mesure complète optimisée a pris **21,56 à 32,11 s** selon la lecture concurrente, dont au plus **6,17 s** pour le plus long FETCH. Deux fichiers temporaires ont totalisé **48,13 Mo**. Sur le même jeu, l’ancien SQL a dépassé le délai de 15 s. En relevant ce seul délai sur le témoin jetable, le passage a pris 184,52 s, avec un FETCH de 47,37 s et 71,82 Mo temporaires. Tous les agrégats sont identiques. [Banc, sondes et limites](../validation/TASK-0204.md#revue-2-et-corrections).

La mesure partage le CPU, la mémoire et les E/S du catalogue. Le p95 d’une page indexée de 40 offres est passé de 0,86 à 6,05 ms pendant le passage optimisé. Sur une sonde qui compte les offres par prix, le p95 est passé de 190,78 à 205,89 ms. Sur le banc indépendant de revue avec l’ancien plan, le passage complet durait 130 à 224 s, le plus long FETCH 3 à 7,6 s et les fichiers temporaires totalisaient 133 Mo. Le p95 de sa sonde catalogue passait de 207 à 300 ms. L’extrapolation vers 650 000 offres risquait alors de dépasser la transaction de cinq minutes. Les distributions et les caches peuvent modifier le plan et les délais. Respecter les seuils de l’étape 0 et différer la mesure en cas de charge, même sous ces seuils.

### Collecte continue, migration 009

Les trois plafonds de l’étape 0 restent à soumettre au propriétaire avec le rôle. La [qualification du 16 décembre](../validation/TASK-0204.md#mesure-du-16-décembre--corrections-de-la-revue-2) porte sur les plafonds exacts de lignes, une photo par observation et une charge simulée. La taille physique maximale reste une borne de précaution. La dispersion des versions, la taille des photos et des textes, le nombre de pages, la fragmentation et les accès concurrents peuvent modifier le coût.

Le lecteur minimal contrôle le volume et parcourt la projection pour les exclusions et les offres qualifiées. Au niveau complet, le lecteur compte séparément les retraits, lit les métriques et le plan mensuel, puis ouvre successivement trois curseurs. Chaque curseur attribue la même position à chaque offre en numérotant toute la projection par identifiant unique dans l’ordre `C`, avant les exclusions. Cette position ne vaut que pour cet instantané. Le premier curseur rapproche les devises, nombres de photos et anomalies de la projection. Le deuxième parcourt les versions strictement antérieures à la capture courante. PostgreSQL classe les pages par date et UUID. Le lecteur conserve en mémoire le prix associé au rang maximal de chaque offre, même si ce prix est inconnu. Le dernier curseur agrège les offres qualifiées et écarte les retraits intervenus depuis le rafraîchissement. Les positions, rangs et montants individuels restent hors du rapport.

Le lecteur privilégie les jointures par hachage pour ces parcours. Les réglages sont locaux à la transaction. Lots de 512, sans worker parallèle, `work_mem=32MB` par opération. Plusieurs opérations peuvent coexister. Connexion limitée à 3 s, attente de verrou à 1 s, instruction et inactivité transactionnelle à 15 s, transaction entière à 5 minutes. Un chevauchement avec le rafraîchissement horaire a été testé. Éviter la pointe et conserver le code d’échec pour le pilote avant toute nouvelle mesure.

## Interprétation

- `catalog_current` a un index unique par identifiant. Les deux égalités du protocole s’appliquent, sans répétitions de publication dans cette projection. Les motifs d’exclusion sont exclusifs, dans l’ordre identité, lien non éligible, retrait connu, observation avant autorisation, future, puis hors rétention. Les bornes de dernière observation sont inclusives. La borne de fin du droit est exclusive.
- `priceEur` compte les montants structurés de la projection. `price` exige aussi une devise EUR vérifiée sur l’observation courante (centimes pour les intentions). Un montant étiqueté EUR ne devient jamais un montant USD. Pays brut et pays de vente au format ISO2 ont des compteurs distincts. La puissance exige une valeur accompagnée d’une unité dans `engine`. Les champs CO₂, masse, première immatriculation, origine douanière et montants de coût sont structurellement absents. Les dix scénarios gardent leurs contraintes et leurs premiers motifs de rejet.
- `missing` signifie champ absent, `invalid` champ présent mais inutilisable, `unavailable` mesure inaccessible. Les quatre états (avec `valid`) couvrent le dénominateur de chaque champ. La devise, les références photo avant filtrage et les anomalies proviennent de `catalogue`, pour le même identifiant, la même dernière observation et le même prix que la projection. Une actualisation plus récente les rend indisponibles. L’identité de page n’est pas matérialisée. La comparaison photo porte sur les références brutes et les références retenues par 004 (y compris sa limite de 200) sur le sous-ensemble aligné. `admittedReferences` compte aussi les références affichables du reste des offres qualifiées.
- Les groupes de marque et de site vendeur utilisent des alias locaux au rapport. Ils permettent de comparer les couvertures sans publier de texte tiers. Leur numérotation dépend de l’ordre du parcours. La cellule `small` peut contenir une seule offre et son effectif se déduit par différence avec le total. Cette divulgation d’effectif sans identité est acceptée. Chaque groupe site ou segment pays/marque de moins de cinq offres rejoint `small` dans sa dimension. Les effectifs et tous les compteurs de champs y sont additionnés.
- `sightings` porte sur les offres qualifiées. Le dernier `sweep` de statut `complete` terminé au plus tard à l’instant du rapport est choisi par fin décroissante puis identifiant décroissant. Un `listing.sweep_cycle` égal indique une offre revue, un cycle antérieur une offre conservée sans nouvelle présence dans ce cycle. `neverSeenInSweep` compte les marqueurs NULL et `overwrittenByLaterSweep` les marqueurs plus récents, qui empêchent de reconstituer la présence dans le cycle de référence. `sweepAgeSeconds` mesure les secondes écoulées depuis sa fin jusqu’à `asOf`. Faute de cycle complet, cet âge vaut `null` et toutes les offres qualifiées rejoignent `unknown`. Ce compteur mesure les marqueurs de couverture, sans déduire une absence des seules pages de contenu modifié. Une absence ne prouve aucun retrait.
- `withdrawals.total` compte toutes les lignes Le Parking dont `withdrawn_at` est renseigné dans l’instantané, même hors projection. Une réactivation efface ce marqueur. `byAge` sépare les âges jusqu’à 1 jour inclus, puis jusqu’à 7 et 30 jours inclus, puis au-delà. Une date future est une anomalie classée `future`. Les tranches non vides de moins de cinq lignes rejoignent `small`. Ne pas ajouter ces retraits au stock ni les soustraire une seconde fois. Seuls ceux encore présents dans la projection peuvent apparaître dans les exclusions. Sans le droit de lecture des retraits, le périmètre reste celui de la projection au dernier rafraîchissement.
- `priceChanges` compare le prix de la version courante (`listing.page_id`) à celui de la **version distincte précédente**. Le collecteur écrit une observation quand un champ change, même si le prix reste identique. Une relecture à contenu identique avance `last_seen` et `last_capture_id` sans créer de version. On retient l’instant strictement antérieur le plus récent depuis le début de l’autorisation puis le plus grand UUID de page à cet instant. Les pages simultanées à la version courante sont exclues. Une paire valide donne `decrease`, `increase` ou `unchanged`, même si des relectures ont suivi. Sans version antérieure dans la fenêtre, un prix courant vérifié donne `unchanged` si `last_seen` dépasse l’instant de la version courante et `singleObservation` à égalité. Le `last_seen` de la projection alignée suffit. Un prix manquant, une devise non vérifiée EUR, une projection désalignée ou une capture courante incohérente donne `unknown`. Aucun saut par-dessus une lacune, aucun recours à l’ancien prix déclaré. Parmi les seuls changements, `relative` répartit la valeur absolue de l’écart divisée par le prix précédent selon les intervalles [0, 5[, [5, 10[, [10, 20[ et ≥ 20 %, avec fusion sous cinq offres dans `small`. Les cinq compteurs globaux gardent leur sens même sur un petit stock.
- Les trois rubriques sont indépendantes. Le contrôle par colonne publie les permissions `listing.sightings`, `listing.withdrawals` et `listing.history` en plus des relations. La présence exige aussi `sweep`, le prix exige aussi `catalogue`, `page` et `observation`. Une permission requise manquante donne `unavailable` pour la rubrique.
- Le plan couvre le mois UTC de mesure. Les attendus de marque et pays sont des comptes de facettes ; ne pas les additionner entre niveaux. La couverture des pays compte les couples marque/pays ciblés et ceux dont le plan pays existe. La part plafonnée prend toutes les lignes de segment du mois, parents compris. Le retard de matérialisation est l’écart entre les maxima de collecte et de projection dans la vue de suivi, distinct de l’âge de première découverte, dernière observation et publication. L’heure de première immatriculation et le nombre de véhicules résolus restent inconnus.
- Le rôle du catalogue a besoin de lire `catalog_current`. La migration 005 donne le SELECT sur les métriques à `aw_leparking_reader`, un rôle distinct. Les permissions auxiliaires effectives du lecteur courant figurent dans `permissions`. En l’absence de SELECT sur une relation auxiliaire, sa mesure reste indisponible. La mesure utilise le même login durant toute la transaction. Les agrégats ne constituent pas une référence de couverture réelle avant l’exécution du pilote.

## Comparer deux rapports privés hors ligne

Depuis le checkout, fournir dans l’ordre les chemins des deux rapports JSON. Le résultat sur stdout reste privé. Aucun accès à PostgreSQL, au réseau ou au profil du lecteur.

```sh
umask 077
node scripts/useful-inventory-compare.mjs "$ancien" "$nouveau"
```

Le comparateur accepte le format Le Parking du 7 décembre sans version et son extension `schemaVersion: 1`. Une autre source ou un schéma incompatible fait échouer la commande. Chaque `value` est le second compteur moins le premier. Les `points` sont la différence des pourcentages calculés séparément sur chaque rapport, arrondie à huit décimales. `before` et `after` reprennent `asOf` et `registryRevision` de chaque rapport, avec `null` en cas d’absence.

En version 1, chaque dictionnaire mesuré publie ses clés connues à zéro si nécessaire. Le comparateur complète aussi les dictionnaires creux de cette version pour les exclusions, la fraîcheur, les rejets, les âges de retrait, les amplitudes et les statuts du plan. Après fusion dans `small`, zéro indique qu’aucune offre n’est publiée séparément dans la tranche. Une valeur absente du rapport du 7 décembre, une rubrique indisponible ou un groupe absent reste `not_comparable`. Les clés libres ne sont jamais reproduites. Les points sans base positive sont aussi `not_comparable`. L’ancien indicateur par run et le nouveau par cycle restent incomparables.

| Compteurs | Base des pourcentages |
| --- | --- |
| Effectifs et exclusions | Entrées de la projection |
| États des champs | Dénominateur du champ dans le groupe considéré |
| Fraîcheur, présence, direction du prix, effectifs des groupes et offres avec photos ou anomalies mesurées | Offres qualifiées |
| Candidats et rejets | Dénominateur de l’intention, rapprochée par identifiant |
| Âge du retrait et amplitude du prix | Retraits et offres ayant changé de prix respectivement |
| Couverture pays et segments du plan | Cibles pays et total des segments respectivement |

Les alias `brandN` et `siteN` peuvent changer de sens entre deux exécutions. Le comparateur additionne les segments de marque publiés par marché sous `FR/published`, etc., et les sites publiés sous `published`. Il conserve séparément les groupes inconnus et `small`. Les couvertures sont recalculées sur les effectifs cumulés. Une variation peut refléter un passage du seuil de publication. Les totaux de références, durées et autres quantités sans dénominateur se lisent uniquement en valeur.

## Répéter la qualification sur données synthétiques

Après la préparation des dépendances ci-dessus, avec Docker disponible pour PostgreSQL, exécuter en série. La dernière commande inclut la suite ordinaire et le banc facultatif de grande taille.

```sh
node --test tests/useful-inventory-compare.test.mjs
node --test tests/useful-inventory-leparking.postgres.mjs
INVENTORY_BENCH=1 node --test tests/useful-inventory-leparking.postgres.mjs
```

La suite PostgreSQL utilise l’image 17 épinglée, un socket privé, un réseau désactivé et les migrations 001 à 009. Seul le PostgreSQL jetable reçoit les écritures. Le grand banc vérifie les limites cgroup v2 de PostgreSQL (4 CPU, 4 Gio, aucun swap) et `shared_buffers=128MB`. Il insère par tranches de 100 000 lignes au maximum, dans l’ordre des captures en permutant les annonces à chaque passe. Sur 2 100 000 offres, 60 % ont une seule version et les autres en ont six, soit 6 300 000 observations. Prévoir de la place pour les tables, les index, les vues, les tris et les journaux de transactions.

Le banc chronomètre trois transactions successives, de BEGIN à ROLLBACK. Au troisième passage, deux autres sessions lancent après la prise de l’instantané un `REFRESH MATERIALIZED VIEW CONCURRENTLY catalog_current` et des écritures de vingt versions par page avec 500 ms de pause. Le banc attend la fin de ces opérations, vérifie le refus sur l’instantané suivant et à l’étape 0, puis teste le retrait. Le maximum des trois transactions doit rester à 210 s ou moins et chaque appel du lecteur doit durer moins de 15 s. Le rapport TAP contient les durées, la médiane, le maximum et la charge effective.
