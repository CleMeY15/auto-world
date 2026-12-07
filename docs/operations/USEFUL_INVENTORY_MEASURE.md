# Mesure ponctuelle du stock utile Le Parking

Le pilote peut lancer **une mesure** après revue de TASK-0204, depuis la racine du checkout revu. L’autorisation du propriétaire du 7 décembre 2026 porte sur les agrégats de `src_leparking_fr`. Utiliser le compte de lecture du catalogue `af_rust_export_reader` et la base `autoworld`. La configuration privée de l’unité catalogue est fournie à la mesure par le même mécanisme systemd LoadCredential, sous la même identité Unix. Le pilote lance l’unité ponctuelle avec son habilitation d’exploitation. Python système lit le profil libpq nommé dans la limite du processus. Les identifiants de connexion restent hors du checkout. Le PostgreSQL de service écoute sur le loopback documenté dans [CATALOG_DATABASE](CATALOG_DATABASE.md).

Préparer Node 22.23.2, pnpm 10.15.0 et le registre compilé, sans connexion SQL.

```sh
pnpm install --frozen-lockfile
pnpm --filter @auto-world/source-registry... build
```

Commande de mesure réelle, depuis ce même répertoire :

```sh
sudo systemd-run --unit=aw-useful-inventory-measure --quiet --pipe --wait --collect \
  -p User=aw-private-catalog -p DynamicUser=yes -p ProtectSystem=strict -p ProtectHome=tmpfs \
  -p "BindReadOnlyPaths=$PWD:/opt/aw-inventory-measure" -p WorkingDirectory=/opt/aw-inventory-measure \
  -p 'ExecStartPre=/usr/bin/cmp -s packages/source-registry/data/private-catalog/src_leparking_fr.json /opt/aw-private-product/packages/source-registry/data/private-catalog/src_leparking_fr.json' \
  -p LoadCredential=pg_service.conf:/etc/aw-private-web/catalog-readonly.conf \
  -p 'Environment=PGSERVICEFILE=%d/pg_service.conf' -p IPAddressDeny=any -p IPAddressAllow=localhost \
  /opt/aw-private-node/bin/node scripts/useful-inventory-leparking.mjs
```

Le JSON agrégé arrive sur stdout après rollback. La durée et l’effectif lu figurent dans `durationMs` et `counts.inputRecords`. L’instant UTC à six décimales vient de PostgreSQL, et `registryRevision` du registre versionné. Un refus du registre empêche toute lecture du stock. Un échec rend un code non nul et aucun rapport partiel. La comparaison préalable avec le registre installé arrête l’unité en cas de divergence. Pour interrompre la mesure depuis un autre terminal, utiliser `sudo systemctl stop aw-useful-inventory-measure.service`. Aucun service à redémarrer, aucune migration, aucun privilège à retirer. Pour retirer l’outil du checkout, révertir la PR.

## Coût et portée

Prévoir deux parcours logiques de la projection (exclusions, puis offres qualifiées), un lot de 512 offres à la fois et des compteurs par groupe. Le nombre d’offres n’a pas de plafond logiciel. Les jointures de collecte, les index et les plans sont lus selon les droits du rôle. `inputRecords` compte les publications matérialisées distinctes, pas les pages disque ou le nombre de lectures physiques. Le volume et la durée sur la base en service sont inconnus. Le test franchit 10 000 offres. Connexion limitée à 3 s, attente de verrou à 1 s, instruction et inactivité transactionnelle à 15 s, transaction entière à 5 minutes. Éviter la période du rafraîchissement horaire. En cas d’échec, conserver le code et laisser le pilote statuer avant toute nouvelle mesure.

## Interprétation

- `catalog_current` a un index unique par identifiant. Les deux égalités du protocole s’appliquent, sans répétitions de publication dans cette projection. Les motifs d’exclusion sont exclusifs, dans l’ordre identité, lien non éligible, observation avant autorisation, future, puis hors rétention. Les bornes de dernière observation sont inclusives. La borne de fin du droit est exclusive.
- `priceEur` compte les montants structurés de la projection. `price` exige aussi une devise EUR vérifiée sur l’observation courante (centimes pour les intentions). Un montant étiqueté EUR ne devient jamais un montant USD. Pays brut et pays de vente au format ISO2 ont des compteurs distincts. La puissance exige une valeur accompagnée d’une unité dans `engine`. Les champs CO₂, masse, première immatriculation, origine douanière et montants de coût sont structurellement absents. Les dix scénarios gardent leurs contraintes et leurs premiers motifs de rejet.
- `missing` signifie champ absent, `invalid` champ présent mais inutilisable, `unavailable` mesure inaccessible. Les quatre états (avec `valid`) couvrent le dénominateur de chaque champ. La devise, les références photo avant filtrage et les anomalies proviennent de `catalogue`, pour le même identifiant, la même dernière observation et le même prix que la projection. Une actualisation plus récente les rend indisponibles. L’identité de page n’est pas matérialisée. La comparaison photo porte sur les références brutes et les références retenues par 004 (y compris sa limite de 200) sur le sous-ensemble aligné. `admittedReferences` compte aussi les références affichables du reste des offres qualifiées.
- Les groupes de marque et de site vendeur utilisent des alias locaux au rapport. Ils permettent de comparer les couvertures sans publier de texte tiers. Leur numérotation dépend de l’ordre du parcours. Les champs et dénominateurs sont recalculés pour chaque groupe. Une annonce du dernier run est une offre observée sur une page de ce run à l’instant de mesure. Le run peut être partiel. Une offre non revue mais encore sous rétention n’est pas un retrait constaté.
- Le plan couvre le mois UTC de mesure. Les attendus de marque et pays sont des comptes de facettes ; ne pas les additionner entre niveaux. La couverture des pays compte les couples marque/pays ciblés et ceux dont le plan pays existe. La part plafonnée prend toutes les lignes de segment du mois, parents compris. Le retard de matérialisation est l’écart entre les maxima de collecte et de projection dans la vue de suivi, distinct de l’âge de première découverte, dernière observation et publication. L’heure de première immatriculation et le nombre de véhicules résolus restent inconnus.
- Le rôle du catalogue a besoin de lire `catalog_current`. La migration 005 donne le SELECT sur les métriques à `aw_leparking_reader`, un rôle distinct. Les permissions auxiliaires effectives du lecteur courant figurent dans `permissions`. En l’absence de SELECT sur une relation auxiliaire, sa mesure reste indisponible. Aucun changement de rôle ni de droit. Les agrégats ne constituent pas une référence de couverture réelle avant l’exécution du pilote.

## Répéter la qualification sur données synthétiques

Après la préparation des dépendances ci-dessus, avec Docker disponible :

```sh
node --test tests/useful-inventory-baseline.test.mjs
node --test tests/useful-inventory-leparking.postgres.mjs
```

Le second test utilise l’image PostgreSQL 17 épinglée, un socket dans un répertoire privé, un réseau désactivé et les migrations 001 à 007. Seul le PostgreSQL jetable reçoit les écritures de préparation.
