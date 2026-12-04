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

## Exploitation courante

```sh
cd ~/.local/share/autofind-prod
docker compose -f compose.json ps
docker compose -f compose.json logs --tail 50 postgres
```

Arrêter la base coupe le catalogue. Avant tout arrêt prévu, suspendre les écrivains : `aw-leparking-collect.service` (unité transitoire : la relancer avec la même commande `systemd-run`, sorties `append:` vers `collect-loop.log` et `collect-loop.err`), `aw-leparking-catalog-refresh.timer`, `autofind-rust-exports.timer` (utilisateur) et `autofind-catalog-auto.timer` (système).

**Attention :** arrêter `auto-world-prototype.service` arrête tout son projet de test `aw-test-435e897c-…`. Depuis la séparation, cela n'affecte plus la production ; c'est ce comportement qui a provoqué la coupure non prévue du 4 décembre (voir la [trace](../validation/TASK-0217-cutover.md)).

## Mise à jour de l'image

Une mise à jour mineure (17.x) garde le format des données. Après fusion d'une PR qui change le digest PostgreSQL d'`infra/images.json` et de `infra/catalog-db/compose.json` :

1. Sauvegarder (sauvegarde quotidienne ou manuelle vérifiée).
2. Copier le nouveau `compose.json` dans `~/.local/share/autofind-prod/`, suspendre les écrivains, puis `docker compose -f compose.json up -d postgres`.
3. Attendre l'état `healthy`, vérifier `postgres --version`, le port 32782 et une lecture du catalogue, puis relancer les écrivains.

Un changement de version majeure exige une procédure séparée (pg_upgrade ou dump/restauration) et la mise à jour du `system_identifier` attendu par l'admission des lots ; il n'est pas couvert ici.

## Retour arrière

- **Vers l'image précédente** : remettre l'ancien digest dans `compose.json` et relancer comme ci-dessus ; les versions mineures 17.x lisent les mêmes données dans les deux sens.
- **Vers l'ancien emplacement** : l'ancienne copie reste dans le volume `aw-test-435e897c-…_postgres-data`, mais le prototype l'utilise et elle ne reçoit plus les écritures réelles depuis le 4 décembre à 05:37 UTC. Y revenir ferait perdre ces écritures ; ce n'est donc qu'un dernier recours, après transfert vérifié des données reçues depuis.

## Données réelles dans le projet de test

La copie du 4 décembre laisse dans la base du prototype une copie figée des annonces réelles. Le prototype ne la lit pas. Sa purge est une décision du propriétaire, à prendre séparément.
