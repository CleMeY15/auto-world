# Mesure ponctuelle du stock utile Le Parking

Le pilote est autorisé à mesurer une fois les agrégats de `src_leparking_fr`, après revue de TASK-0204. Le rapport indique les permissions effectives dans `permissions`. Le profil libpq impose la base `autoworld` et vérifie que le login de session correspond au rôle du profil.

| Droits de lecture | Ce que le pilote pourra interpréter |
| --- | --- |
| Minimal, prévu par [PRIVATE_CATALOG_RELEASE](PRIVATE_CATALOG_RELEASE.md) (`USAGE` sur `aw_leparking`, `SELECT` sur `catalog_current` et `catalog_choices`) | Population, exclusions, couverture des champs projetés dont le montant structuré `priceEur`, photos admises et fraîcheur des offres. Pour **100 % des offres**, `price` vérifié et `currency` valent `unavailable` et les sightings valent `unknown`. Les intentions qui atteignent le critère de prix donnent `price_unverifiable` (un rejet pays peut le précéder). Les photos brutes et anomalies restent inconnues, le retard de rafraîchissement, le plan et sa part de segments plafonnés sont `unavailable`. |
| Complet, avec le rôle dédié `aw_inventory_measure` | Vérification du prix et de la devise, photos brutes et anomalies sur les observations alignées, présence dans le dernier run complet, retard de matérialisation, couverture mensuelle du plan et segments plafonnés. Le rapport distingue les données absentes, désalignées ou indisponibles. |

## Rôle dédié

Le pilote soumet [role.sql](../../scripts/ops/inventory-measure/role.sql) et
[revoke.sql](../../scripts/ops/inventory-measure/revoke.sql) au propriétaire.
**Exécuter les commandes suivantes uniquement après son accord**, depuis le
checkout revu. Le lecteur historique conserve ses propres droits.

**1. Vérifier la règle HBA et installer le rôle.** Le point d’entrée est
`127.0.0.1:32782`, base `autoworld`, conteneur `autofind-prod-postgres-1`
([base du catalogue](CATALOG_DATABASE.md)). Inspecter les règles dans leur ordre
effectif. Pour le même trajet TCP via Docker que le lecteur actuel, vérifier
la première correspondance pour chacun des deux logins (base, adresse cliente
vue du serveur, type de connexion, utilisateur ou groupe et méthode SCRAM).
Une règle réservée à l’ancien lecteur ne couvre pas le nouveau. En cas d’erreur,
de règle incompatible ou d’authentification incertaine, suspendre ici et
signaler au propriétaire. Ce contrôle laisse `pg_hba.conf` intact.

```bash
pgadmin=(docker exec -i autofind-prod-postgres-1 psql -X -v ON_ERROR_STOP=1 -U aw_bootstrap -d autoworld)
"${pgadmin[@]}" -c 'SELECT rule_number,type,database,user_name,address,netmask,auth_method,error FROM pg_hba_file_rules ORDER BY rule_number'
"${pgadmin[@]}" < scripts/ops/inventory-measure/role.sql
```

Le script est transactionnel. Le rôle peut lire dix relations de `aw_leparking`.
Des ACL de base PostgreSQL laissées à leurs valeurs initiales peuvent empêcher
l’installation : `TEMP` sur `autoworld` ou `CONNECT` sur une autre base ouverte
sont normalement accordés à `PUBLIC`. Un rôle ne peut pas soustraire un privilège
reçu de `PUBLIC`. En cas de refus, conserver le diagnostic et revenir au
propriétaire avant toute modification d’ACL partagées.

**2. Définir le mot de passe.** Générer un secret aléatoire dans le gestionnaire
de mots de passe et le saisir aux deux invites masquées de psql. Dans psql,
exécuter la méta-commande ci-dessous puis quitter.

```bash
docker exec -it autofind-prod-postgres-1 psql -X -v ON_ERROR_STOP=1 -U aw_bootstrap -d autoworld
```

```text
\password aw_inventory_measure
\q
```

**3. Installer le profil privé.** Utiliser un secret alphanumérique de forte
entropie pour la saisie INI. Le shell root le lit sans écho sur le terminal.
Le fichier est créé exclusivement et avec les permissions finales dès l’ouverture.
Le profil utilise la connexion TCP locale du catalogue. Si le déploiement exige
TLS, employer `verify-full` avec une identité serveur vérifiable.

```bash
sudo bash -ec '
  set +x
  umask 077
  set -C
  conf=/etc/aw-private-web/inventory-measure.conf
  IFS= read -rs -p "Mot de passe du rôle dédié : " pw </dev/tty
  printf "\n" >/dev/tty
  [[ $pw =~ ^[[:alnum:]]+$ ]]
  printf "[aw_inventory_measure]\nhost=127.0.0.1\nport=32782\ndbname=autoworld\nuser=aw_inventory_measure\npassword=%s\nsslmode=disable\n" "$pw" > "$conf"
  chown root:root "$conf"
  stat -c "%U:%G %a" "$conf"
'
```

Vérifier la sortie `root:root 600`.

**4. Préparer le registre et exécuter les étapes 0 et 1.**

Depuis la racine du checkout revu, préparer Node 22.23.2, pnpm 10.15.0 et le registre compilé.

```bash
pnpm install --frozen-lockfile
pnpm --filter @auto-world/source-registry... build
```

Utiliser le même shell Bash pour les deux étapes. L’étape 0 valide le montage et les deux comparaisons du pré-démarrage, la lisibilité du credential et le chargement du code, sans ouvrir de connexion SQL.

```bash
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

sudo systemd-run "${P[@]}" --unit=aw-useful-inventory-check /bin/sh -ec '
  mountpoint -q /opt/aw-inventory-measure
  test -r "$CREDENTIALS_DIRECTORY/pg_service.conf"
  test -r packages/source-registry/data/private-catalog/src_leparking_fr.json
  test -x /usr/bin/python3
  /opt/aw-private-node/bin/node --import ./scripts/useful-inventory-leparking.mjs --import ./packages/source-registry/bin/leparking-catalog-grant.mjs -e ""
  echo sandbox_ok'
```

Étape 1, uniquement après `sandbox_ok`. Le shell du pilote crée le fichier horodaté sous `$HOME` en mode 0600. Seul un succès donne un rapport exploitable.

```bash
(
  set -e
  umask 077
  report=$(mktemp "$HOME/stock-leparking-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX.json")
  sudo systemd-run "${P[@]}" --unit=aw-useful-inventory-measure \
    /bin/sh -c 'PGSERVICEFILE="$CREDENTIALS_DIRECTORY/pg_service.conf" exec /opt/aw-private-node/bin/node scripts/useful-inventory-leparking.mjs' >"$report"
  printf '%s\n' "$report"
)
```

Le JSON agrégé arrive après rollback. `durationMs`, `counts.inputRecords`, l’instant UTC à six décimales et `registryRevision` identifient la mesure. Un refus du registre empêche toute lecture du stock. Un échec rend un code non nul et aucun rapport partiel. Pour interrompre la mesure, utiliser `sudo systemctl stop aw-useful-inventory-measure.service`. Retour arrière par réversion de la PR.

**5. Retirer le rôle et le credential**, y compris après un échec. Attendre la
fin du service et la fermeture de sa connexion avant le retrait. Le retrait
annule sa transaction en cas de dépendance inattendue. Examiner ce diagnostic
avant de poursuivre.

```bash
"${pgadmin[@]}" < scripts/ops/inventory-measure/revoke.sql &&
  sudo rm -- /etc/aw-private-web/inventory-measure.conf
```

## Coût et portée

Sur PostgreSQL 17.12 jetable, avec 500 000 offres et 1,5 M d’observations de seize photos chacune, le passage complet corrigé a pris 15,274 s, dont 0,534 s pour le plus long lot. Le volume temporaire cumulé passe de 3,204 Go à 71,8 Mo. Au niveau minimal, prévoir comme référence de banc 7,200 s sans écriture temporaire. Ces durées dépendent du cache, du volume, des index et de la charge en service. [Méthode et résultats avant/après](../validation/TASK-0204.md#charge-avantaprès).

Au niveau minimal, deux parcours de `catalog_current` comptent les exclusions puis les offres qualifiées. Au niveau complet, la vue de suivi ajoute un troisième parcours et un comptage de `catalog_choices`. Le `max(last_seen)` de cette vue lit intégralement `listing`, sans index adapté. Pour chaque offre qualifiée, le rapprochement dans `catalogue` cherche désormais une clé dans `listing` puis une clé dans `observation`. Le plan du banc utilise leurs deux clés primaires et évite un balayage complet des 1,5 M d’observations. Les présences au dernier run ajoutent une lecture de ses pages et des entrées correspondantes de l’index des observations. Les tables du plan mensuel et les statuts sont lus séparément. Le plan physique dépend des statistiques et de la distribution en service.

Lots de 512, sans worker parallèle pour les requêtes de mesure. Connexion limitée à 3 s, attente de verrou à 1 s, instruction et inactivité transactionnelle à 15 s, transaction entière à 5 minutes. Éviter la période du rafraîchissement horaire. En cas d’échec, conserver le code et laisser le pilote statuer avant toute nouvelle mesure.

## Interprétation

- `catalog_current` a un index unique par identifiant. Les deux égalités du protocole s’appliquent, sans répétitions de publication dans cette projection. Les motifs d’exclusion sont exclusifs, dans l’ordre identité, lien non éligible, observation avant autorisation, future, puis hors rétention. Les bornes de dernière observation sont inclusives. La borne de fin du droit est exclusive.
- `priceEur` compte les montants structurés de la projection. `price` exige aussi une devise EUR vérifiée sur l’observation courante (centimes pour les intentions). Un montant étiqueté EUR ne devient jamais un montant USD. Pays brut et pays de vente au format ISO2 ont des compteurs distincts. La puissance exige une valeur accompagnée d’une unité dans `engine`. Les champs CO₂, masse, première immatriculation, origine douanière et montants de coût sont structurellement absents. Les dix scénarios gardent leurs contraintes et leurs premiers motifs de rejet.
- `missing` signifie champ absent, `invalid` champ présent mais inutilisable, `unavailable` mesure inaccessible. Les quatre états (avec `valid`) couvrent le dénominateur de chaque champ. La devise, les références photo avant filtrage et les anomalies proviennent de `catalogue`, pour le même identifiant, la même dernière observation et le même prix que la projection. Une actualisation plus récente les rend indisponibles. L’identité de page n’est pas matérialisée. La comparaison photo porte sur les références brutes et les références retenues par 004 (y compris sa limite de 200) sur le sous-ensemble aligné. `admittedReferences` compte aussi les références affichables du reste des offres qualifiées.
- Les groupes de marque et de site vendeur utilisent des alias locaux au rapport. Ils permettent de comparer les couvertures sans publier de texte tiers. Leur numérotation dépend de l’ordre du parcours. Chaque groupe site ou segment pays/marque de moins de cinq offres rejoint `small` dans sa dimension. Les effectifs et tous les compteurs de champs y sont additionnés. Une annonce du dernier run est une offre observée sur une page de ce run à l’instant de mesure. Seuls les runs de statut `complete` sont retenus, par début décroissant. En l’absence de run complet lisible, la présence reste inconnue. Une offre non revue mais encore sous rétention n’est pas un retrait constaté.
- Le plan couvre le mois UTC de mesure. Les attendus de marque et pays sont des comptes de facettes ; ne pas les additionner entre niveaux. La couverture des pays compte les couples marque/pays ciblés et ceux dont le plan pays existe. La part plafonnée prend toutes les lignes de segment du mois, parents compris. Le retard de matérialisation est l’écart entre les maxima de collecte et de projection dans la vue de suivi, distinct de l’âge de première découverte, dernière observation et publication. L’heure de première immatriculation et le nombre de véhicules résolus restent inconnus.
- Le rôle du catalogue a besoin de lire `catalog_current`. La migration 005 donne le SELECT sur les métriques à `aw_leparking_reader`, un rôle distinct. Les permissions auxiliaires effectives du lecteur courant figurent dans `permissions`. En l’absence de SELECT sur une relation auxiliaire, sa mesure reste indisponible. La mesure utilise le même login durant toute la transaction. Les agrégats ne constituent pas une référence de couverture réelle avant l’exécution du pilote.

## Répéter la qualification sur données synthétiques

Après la préparation des dépendances ci-dessus, avec Docker disponible :

```sh
node --test tests/useful-inventory-baseline.test.mjs
node --test tests/useful-inventory-leparking.postgres.mjs
```

Le second test utilise l’image PostgreSQL 17 épinglée, un socket dans un répertoire privé, un réseau désactivé et les migrations 001 à 007. Seul le PostgreSQL jetable reçoit les écritures de préparation.
