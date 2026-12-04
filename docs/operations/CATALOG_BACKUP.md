# Sauvegarde et vérification du catalogue PostgreSQL

Le pilote utilise le compte Linux qui accède à Docker et qui conservera les dumps. Prérequis : Python 3.11 ou ultérieur, Docker et PostgreSQL 17 officiel. Prévoir sur disque la place pour la rétention et un dump en cours. La vérification nécessite assez de mémoire et de capacité tmpfs pour la base décompressée, ses index et les fichiers temporaires de restauration.

## Installation par le pilote

Depuis la racine du checkout validé, après la bascule vers le conteneur cible :

```sh
src=scripts/ops/catalog-backup
install -d -m 700 ~/.local/lib/autofind-catalog-backup
install -m 600 "$src/catalog.py" ~/.local/lib/autofind-catalog-backup/
mkdir -p ~/.config/systemd/user
install -m 644 "$src"/autofind-catalog-*.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user start autofind-catalog-backup.service
systemctl --user start autofind-catalog-verify.service
systemctl --user enable --now autofind-catalog-{backup,verify}.timer
systemctl --user list-timers 'autofind-catalog-*'
loginctl show-user "$USER" -p Linger
```

Utiliser Bash pour ces commandes. Pour un fonctionnement après déconnexion et au démarrage sans session interactive, le gestionnaire utilisateur doit rester actif (linger). Les minuteurs persistants rattrapent un déclenchement manqué. Horaires UTC : sauvegarde à 02 h 15 chaque jour, restauration le dimanche à 04 h 15, chacune avec un délai aléatoire maximal de 15 minutes.

Les deux commandes acceptent `--container NAME` (par défaut `autofind-prod-postgres-1`) et `--root PATH` (par défaut `~/.local/share/autofind-db-backups`). Pour modifier une valeur sous systemd, utiliser `systemctl --user edit` sur chacun des deux services, section `[Service]`, ligne `ExecStart=` vide puis ligne ExecStart de l'unité avec les paramètres souhaités. Employer le même chemin absolu dans les deux services.

## Lecture des résultats

`journalctl --user -u autofind-catalog-backup.service -u autofind-catalog-verify.service` donne l'issue de chaque exécution. Contrôler la fraîcheur du dernier dossier UTC et du dernier `verify.json` avec `ok: true`. Une erreur laisse le service en échec. Relancer le service concerné après correction, par exemple après avoir libéré de la mémoire si la restauration dépasse le tmpfs.

Le dossier racine appartient au compte du pilote et doit avoir le mode 0700. Les fichiers sont en 0600. Protéger particulièrement `globals.sql`, qui contient les vérificateurs de mot de passe des rôles. Le script lance les utilitaires dans le conteneur source, exporte un instantané en lecture seule et l'utilise pour le dump et les comptes de toutes les tables de base applicatives. Les lectures utilisent les verrous partagés de PostgreSQL. Les rôles proviennent du dump global séparé.

Seul un dump achevé est publié par renommage. Le reçu indique tailles, SHA-256 et comptes par schéma et table. La rotation conserve l'union des dernières sauvegardes de sept dates UTC et de quatre semaines ISO distinctes. Un dump qui satisfait les deux critères compte une seule fois. La rotation ignore les dossiers manuels, partiels et les liens. Après interruption brutale, le pilote peut inspecter les dossiers `.partial` hors exécution.

Les commandes se sérialisent sur la racine. Elles retirent les conteneurs résiduels portant le label de vérification propre à cette racine. La vérification contrôle tailles et empreintes, restaure les rôles puis la base avec ses propriétaires dans un PostgreSQL neuf (ID d'image de la source, réseau isolé, données en mémoire). Elle compare chaque compte et enregistre le verdict dans le dossier restauré. Consulter le journal pour les échecs antérieurs à la sélection du dump. Les copies demeurent sur le VPS ; la perte de son disque emporte ces copies.

## Désinstallation

Attendre la fin de toute exécution en cours, puis :

```sh
systemctl --user disable --now autofind-catalog-{backup,verify}.timer
rm -f ~/.config/systemd/user/autofind-catalog-{backup,verify}.{timer,service}
rm -f ~/.local/lib/autofind-catalog-backup/catalog.py
systemctl --user daemon-reload
```

Retirer également les surcharges créées pour ces services, le cas échéant. Les dumps et reçus restent à la disposition du pilote.
