# Sauvegarde et vérification du catalogue PostgreSQL

Le pilote utilise le compte Linux qui accède à Docker et qui conservera les dumps. Prérequis : Python 3.11 ou ultérieur, Docker et PostgreSQL 17 officiel. Prévoir sur disque la place pour la rétention et un dump en cours. Avant une sauvegarde, le script exige sur la racine au moins le maximum de 10 Gio et trois fois la taille du dernier dump. Avant une vérification, il exige sur le disque de Docker 10 Gio plus 1,5 fois la taille de la base source mesurée pendant la transaction de comptage (six fois la taille de l’archive pour un ancien reçu). Prévoir davantage si les données se compressent fortement.

## Installation par le pilote

Depuis la racine du checkout validé, après la bascule vers le conteneur cible :

```bash
src=scripts/ops/catalog-backup
install -d -m 700 ~/.local/lib/autofind-catalog-backup
install -m 600 "$src/catalog.py" ~/.local/lib/autofind-catalog-backup/
mkdir -p ~/.config/systemd/user
units=(autofind-catalog-backup.service autofind-catalog-backup.timer
       autofind-catalog-verify.service autofind-catalog-verify.timer)
for unit in "${units[@]}"; do install -m 644 "$src/$unit" ~/.config/systemd/user/; done
systemctl --user daemon-reload
systemctl --user start autofind-catalog-backup.service
systemctl --user start autofind-catalog-verify.service
systemctl --user enable --now autofind-catalog-{backup,verify}.timer
systemctl --user list-timers autofind-catalog-{backup,verify}.timer
loginctl show-user "$USER" -p Linger
```

Utiliser Bash pour ces commandes. Pour un fonctionnement après déconnexion et au démarrage sans session interactive, le gestionnaire utilisateur doit rester actif (linger). Les minuteurs persistants rattrapent un déclenchement manqué. Horaires UTC : sauvegarde à 02 h 15 chaque jour, restauration le dimanche à 04 h 15, chacune avec un délai aléatoire maximal de 15 minutes.

Les deux commandes acceptent `--container NAME` (par défaut `autofind-prod-postgres-1`) et `--root PATH` (par défaut `~/.local/share/autofind-db-backups`). Pour modifier une valeur sous systemd, utiliser `systemctl --user edit` sur chacun des deux services, section `[Service]`, ligne `ExecStart=` vide puis ligne ExecStart de l'unité avec les paramètres souhaités. Employer le même chemin absolu dans les deux services.

## Lecture des résultats

`journalctl --user -u autofind-catalog-backup.service -u autofind-catalog-verify.service` donne l'issue de chaque exécution. Contrôler la fraîcheur du dernier dossier UTC et du dernier `verify.json` avec `ok: true`. Les délais maximaux sont de 1 h pour la sauvegarde et 4 h pour la vérification. Après échec, systemd réessaie après 15 minutes avec une limite de trois démarrages en deux heures.

Le dossier racine appartient au compte du pilote et doit avoir le mode 0700. Les fichiers sont en 0600. Protéger particulièrement `globals.sql`, qui contient les vérificateurs de mot de passe des rôles. Le script lance les utilitaires dans le conteneur source, exporte un instantané en lecture seule et l'utilise pour le dump et les comptes de toutes les tables de base applicatives. Les lectures utilisent les verrous partagés de PostgreSQL. Les rôles proviennent du dump global séparé.

Seul un dump achevé est publié par renommage. Le reçu indique tailles, SHA-256 et comptes par schéma et table. La rotation conserve l'union des dernières sauvegardes de sept dates UTC et de quatre semaines ISO distinctes. Un dump qui satisfait les deux critères compte une seule fois. La rotation ignore les dossiers manuels, partiels et les liens. Les dossiers futurs ou sans reçu sont journalisés et conservés. Avant le dump suivant, le script supprime sous verrou les répertoires résiduels au format exact `AAAAMMJJThhmmssZ.partial`.

Les commandes se sérialisent sur la racine. Elles retirent les conteneurs résiduels portant le label de vérification propre à cette racine. La vérification contrôle tailles et empreintes, restaure les rôles puis la base avec ses propriétaires dans un PostgreSQL neuf (ID d'image de la source, réseau isolé, volume disque jetable portant le même label, mémoire et mémoire + swap plafonnées à 1 Gio, deux CPU, oom-score-adj 1000). Avant le nettoyage, elle relève l’état OOMKilled du conteneur dans `verify.json` (champ `oom_killed`) et journalise tout arrêt par manque de mémoire. Elle compare chaque compte et enregistre le verdict dans le dossier restauré. Consulter le journal pour les échecs antérieurs à la sélection du dump. Les copies demeurent sur le VPS ; la perte de son disque emporte ces copies.

Après un SIGKILL (délai d’arrêt dépassé ou `kill -9`), le nettoyage peut être interrompu et des backends pg_dump peuvent rester actifs. Un opérateur peut exécuter cette requête en lecture seule sur le serveur source et comparer le nom et l’heure de démarrage avec la sauvegarde interrompue.

```sql
SELECT pid, application_name, backend_start, state
FROM pg_stat_activity
WHERE application_name LIKE 'autofind-catalog-backup-%'
ORDER BY backend_start;
```

## Désinstallation

Depuis le compte du pilote, remplacer la racine ci-dessous si une surcharge la modifie. Les deux commandes Docker doivent rendre une sortie vide.

```bash
systemctl --user disable --now autofind-catalog-{backup,verify}.timer
systemctl --user stop autofind-catalog-{backup,verify}.service
units=(autofind-catalog-backup.service autofind-catalog-backup.timer
       autofind-catalog-verify.service autofind-catalog-verify.timer)
systemctl --user reset-failed "${units[@]}"
rm -f ~/.config/systemd/user/autofind-catalog-{backup,verify}.{timer,service}
rm -rf -- ~/.local/lib/autofind-catalog-backup
systemctl --user daemon-reload
root="$HOME/.local/share/autofind-db-backups"
hash=$(python3 -c 'import hashlib,os,pathlib,sys; print(hashlib.sha256(os.fsencode(pathlib.Path(sys.argv[1]).resolve())).hexdigest())' "$root")
docker ps -aq --filter "label=tech.autofind.catalog-verify=$hash"
docker volume ls -q --filter "label=tech.autofind.catalog-verify=$hash"
```

Retirer également les surcharges créées pour ces services, le cas échéant. Les dumps et reçus restent à la disposition du pilote.
