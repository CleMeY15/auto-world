# Base PostgreSQL du catalogue privé

Depuis le 4 décembre 2026, la base `autoworld` qui porte les annonces réelles (Le Parking, Leboncoin masqué) tourne dans un projet Docker Compose dédié, `autofind-prod`, séparé des projets de test du prototype ([TASK-0217](../../roadmap/tasks/TASK-0217-real-data-runtime-protection.md), lot C).

| Élément | Valeur |
| --- | --- |
| Définition | [`infra/catalog-db/compose.json`](../../infra/catalog-db/compose.json), installée dans `~/.local/share/autofind-prod/` avec `postgres.env` (0600, hors dépôt) |
| Conteneur | `autofind-prod-postgres-1` |
| Volume | `autofind-prod_pgdata` |
| Image | le digest PostgreSQL d'[`infra/images.json`](../../infra/images.json), contrôlé par `tests/catalog-db-compose.test.mjs` et scanné chaque semaine ([ADR-0047](../decisions/ADR-0047-close-image-admission.md)) |
| Écoute | `127.0.0.1:32782`, inchangée : les clients (lecteur du catalogue, collecte et rafraîchissement Le Parking, import et admission des lots Rust) gardent leur configuration |
| Identité | `system_identifier` 7705937668663697446, vérifié par l'admission des lots ; une copie physique le conserve, un dump/restauration le changerait |

## Ressources du conteneur

Depuis le 15 décembre 2026, le conteneur dispose de 4 processeurs et de 4 Go de mémoire, au lieu de 1 processeur et 768 Mo. Avec 2 millions d'annonces Le Parking, la vue `aw_leparking.catalog_current` pèse 1,4 Go et ses index 1,3 Go. Le comptage par pays du catalogue membre prenait alors 2,9 s pour une limite de 1 s, et chaque chargement de liste échouait (« Le catalogue est momentanément indisponible »). Il prend 0,35 s avec ces ressources. Le rafraîchissement horaire passe aussi `VACUUM (ANALYZE)` sur les deux vues pour que ce comptage reste un parcours d'index seul.

Le changement a été appliqué à chaud avec `docker update --cpus 4 --memory 4g --memory-swap 4g autofind-prod-postgres-1`, sans redémarrage. Le `compose.json` installé reprend les mêmes valeurs pour la prochaine recréation, y compris `memswap_limit` égal à `mem_limit` (pas de swap). Pour revenir en arrière : `docker update --cpus 1 --memory 768m --memory-swap 1536m autofind-prod-postgres-1`, l'ancien `compose.json`, puis la version précédente de `connectors/leparking/refresh_catalog.py` réinstallée avec `install -m 0644` dans `~/.local/share/aw-leparking/`.

## Exploitation courante

```sh
cd ~/.local/share/autofind-prod
docker compose -f compose.json ps
docker compose -f compose.json logs --tail 50 postgres
```

Arrêter la base coupe le catalogue. Avant tout arrêt prévu, suspendre les écrivains dans cet ordre :

1. **Collecte Le Parking** (`aw-leparking-collect.service`, unité transitoire utilisateur). Attendre la fin du lot en cours, signalée par une nouvelle ligne `lot=… code=…` dans `~/.local/share/aw-leparking/collect-loop.log`, puis l'arrêter pendant sa pause de 30 s : `systemctl --user stop aw-leparking-collect.service`.
2. **Minuteurs** : `systemctl --user stop aw-leparking-catalog-refresh.timer autofind-rust-exports.timer` et `sudo systemctl stop autofind-catalog-auto.timer`. Arrêter un minuteur laisse finir le service déjà lancé. Ces services sont de type `oneshot` et restent `activating` pendant leur exécution : attendre que **chacun** affiche `ActiveState=inactive` et `Result=success` :

   ```sh
   systemctl --user show -p ActiveState -p Result aw-leparking-catalog-refresh.service autofind-rust-exports.service
   systemctl show -p ActiveState -p Result autofind-catalog-auto.service
   ```

   Un autre résultat impose de lire le journal du service (`journalctl --user -u …` ou `journalctl -u …`) avant de poursuivre.
3. **Contrôle** : aucune session `aw_leparking_writer`, `af_rust_export_writer` ou `aw_leparking_refresher` dans `pg_stat_activity`.

Les minuteurs `autofindex-*` suppriment des fichiers de preuve arrivés à échéance ; ils n'accèdent pas à la base et n'ont pas à être suspendus.

Reprise après l'opération : relancer les trois minuteurs, puis recréer l'unité transitoire de collecte avec ses sorties :

```sh
systemctl --user reset-failed aw-leparking-collect.service 2>/dev/null || true
systemd-run --user --unit=aw-leparking-collect --working-directory=/home/autoworld \
  -p StandardOutput=append:/home/autoworld/.local/share/aw-leparking/collect-loop.log \
  -p StandardError=append:/home/autoworld/.local/share/aw-leparking/collect-loop.err \
  /bin/bash /home/autoworld/.local/share/aw-leparking/collect-loop.sh
```

Vérifier ensuite que l'unité est `active`, qu'une session `aw_leparking_writer` apparaît et que `collect-loop.err` montre des requêtes réussies. Ne relancer la collecte que si elle tournait avant l'arrêt.

**Attention :** arrêter `auto-world-prototype.service` arrête tout son projet de test `aw-test-435e897c-…`. Depuis la séparation, cela n'affecte plus la production ; c'est ce comportement qui a provoqué la coupure non prévue du 4 décembre (voir la [trace](../validation/TASK-0217-cutover.md)).

## Migration Le Parking 010 — historique des prix

[ADR-0051](../decisions/ADR-0051-leparking-price-history.md) réserve l'historique au lecteur privé. Sur la base réelle, obtenir l'accord nommé du propriétaire pour la migration. L'activation web exige un accord qui nomme aussi `AUTOFIND_PRICE_HISTORY=1`. Garder cet indicateur absent pendant la migration.

Depuis la racine du dépôt, utiliser le service libpq du propriétaire du schéma, après vérification de la cible, de la sauvegarde et de la présence de 009. Le rôle `af_rust_export_reader` doit déjà pouvoir utiliser le schéma et lire `catalog_current`. Remplacer `SERVICE_PROPRIETAIRE` par le nom du service autorisé.

```sh
psql -X -v ON_ERROR_STOP=1 "service=SERVICE_PROPRIETAIRE" -f connectors/leparking/migrations/010.up.sql
```

La transaction crée la vue avec `security_barrier` et accorde sa lecture. Elle ne modifie ni données ni index. Après un échec de verrouillage (10 s), rechercher la transaction bloquante avant de réessayer. Vérifier sous le compte propriétaire que la barrière, le droit de lecture et les colonnes attendues donnent vrai et que les trois tables renvoient faux dans les deux colonnes de droits.

```sql
SELECT 'security_barrier=true' = ANY(reloptions)
FROM pg_class WHERE oid='aw_leparking.price_history'::regclass;

SELECT has_table_privilege('af_rust_export_reader','aw_leparking.price_history','SELECT'),
       array_agg(attname::text ORDER BY attnum) = ARRAY['source_listing_id','observed_at','price_eur']
FROM pg_attribute
WHERE attrelid='aw_leparking.price_history'::regclass AND attnum>0 AND NOT attisdropped;

SELECT t, has_table_privilege('af_rust_export_reader', t,
           'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'),
       has_any_column_privilege('af_rust_export_reader', t, 'SELECT,INSERT,UPDATE,REFERENCES')
FROM unnest(ARRAY['aw_leparking.observation','aw_leparking.page','aw_leparking.listing']) t;
```

Une fois le lecteur mis à jour, vérifier sur son socket qu'une fiche éligible renvoie un historique 200, même si la liste des changements autorisés est vide. Surveiller le statut et la durée de `parking_history` ainsi que le code fixe `reason` en cas d'indisponibilité du lecteur. Ne consigner ni identifiant ni prix. Le lecteur s'arrête au dernier instant publié dans la fiche. Un retrait coupe l'historique sans attendre le rafraîchissement. Un délai SQL supérieur à 300 ms produit un 503 limité à cette route.

Pour revenir en arrière, désactiver d'abord l'indicateur web. Retirer 010 avant tout retour arrière de 009. La suppression de la vue retire son droit et conserve les observations. La vérification doit renvoyer vrai.

```sh
psql -X -v ON_ERROR_STOP=1 "service=SERVICE_PROPRIETAIRE" -f connectors/leparking/migrations/010.down.sql
psql -X -v ON_ERROR_STOP=1 "service=SERVICE_PROPRIETAIRE" -c "SELECT to_regclass('aw_leparking.price_history') IS NULL"
```

## Mise à jour de l'image

Une mise à jour mineure (17.x) garde le format des données. Après fusion d'une PR qui change le digest PostgreSQL d'`infra/images.json` et de `infra/catalog-db/compose.json` :

1. Sauvegarder (sauvegarde quotidienne ou manuelle vérifiée).
2. Copier le nouveau `compose.json` dans `~/.local/share/autofind-prod/`, suspendre les écrivains, puis `docker compose -f compose.json up -d postgres`.
3. Attendre l'état `healthy`, vérifier `postgres --version`, le port 32782 et une lecture du catalogue, puis relancer les écrivains.

Un changement de version majeure exige une procédure séparée (pg_upgrade ou dump/restauration) et la mise à jour du `system_identifier` attendu par l'admission des lots ; il n'est pas couvert ici.

## Retour arrière

- **Vers l'image précédente.** Les versions mineures d'une même version majeure de PostgreSQL ne changent pas le format des données. Avant d'y revenir, vérifier dans les notes de version des versions concernées qu'aucune étape spécifique n'est demandée, et disposer d'une sauvegarde restaurable récente. Ensuite : suspendre les écrivains, remettre l'ancien digest dans le `compose.json` installé, relancer et contrôler comme pour une mise à jour.
- **Vers l'ancien emplacement (dernier recours).** L'ancienne copie reste dans le volume `aw-test-435e897c-…_postgres-data`. Le prototype l'utilise, et elle ne reçoit plus les écritures réelles depuis le 4 décembre à 05:37 UTC. Procédure :
  1. suspendre à nouveau tous les écrivains (voir plus haut) ;
  2. transférer vers l'ancienne copie les données reçues depuis la bascule, puis vérifier le transfert table par table ;
  3. empêcher durablement le prototype de reprendre ce volume, alors que la production sert encore le catalogue. Son fichier d'unité se trouve dans `~/.config/systemd/user/`, là où `systemctl --user mask` doit créer son lien : il faut donc le déplacer avant de masquer.

     ```sh
     systemctl --user stop auto-world-prototype.service      # arrête tout son projet, ancienne copie comprise
     systemctl --user disable auto-world-prototype.service
     mkdir -p ~/.config/systemd/user-disabled
     mv ~/.config/systemd/user/auto-world-prototype.service ~/.config/systemd/user-disabled/
     systemctl --user daemon-reload
     systemctl --user mask auto-world-prototype.service
     systemctl --user show -p LoadState -p ActiveState auto-world-prototype.service
     docker ps --filter volume=aw-test-435e897c-aa57-4574-8087-cff23603030f_postgres-data
     ```

     Poursuivre seulement si l'unité affiche `LoadState=masked` et `ActiveState=inactive`, et si aucun conteneur n'utilise l'ancien volume. Sinon, arrêter le retour arrière : la production sert toujours le catalogue. Le prototype reste masqué jusqu'à son rattachement à un volume de test distinct ; pour le rétablir, démasquer, remettre le fichier en place, recharger puis réactiver. Arrêter ensuite `autofind-prod-postgres-1` ;
  4. servir l'ancien volume par un conteneur dédié, hors du projet du prototype, avec l'image qu'il utilisait, le montage `-v aw-test-435e897c-aa57-4574-8087-cff23603030f_postgres-data:/var/lib/postgresql/data`, la publication `-p 127.0.0.1:32782:5432`, `--env-file ~/.local/share/autofind-prod/postgres.env` et les limites du service de référence ;
  5. avant de relancer les écrivains, vérifier que :
     - `docker port` montre que 32782 est publié par ce conteneur dédié ;
     - `docker inspect` montre que son montage a exactement le nom de volume attendu et la destination `/var/lib/postgresql/data` ;
     - `docker ps --filter volume=aw-test-435e897c-aa57-4574-8087-cff23603030f_postgres-data` ne liste aucun autre conteneur actif.

     Les deux copies ont le même `system_identifier` : ce contrôle seul ne les distingue pas.

## Données réelles dans le projet de test

La copie du 4 décembre laisse dans la base du prototype une copie figée des annonces réelles. Le prototype ne la lit pas. Sa purge est une décision du propriétaire, à prendre séparément.
