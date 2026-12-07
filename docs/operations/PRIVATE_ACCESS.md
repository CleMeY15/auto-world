# Ouvrir les demandes d’accès sur autofind.tech

Le pilote intervient après revue indépendante, qualification du SHA intégré et accord du propriétaire. La fonctionnalité est désactivée par défaut. Utiliser le circuit de publication protégé et les comptes de service de [l’accès privé](PRIVATE_WEB.md). Le modèle nginx du dépôt doit être intégré au frontal réellement géré par le publisher en conservant ses routes catalogue et recette.

## Préparer la messagerie et la conservation

Choisir un relais SMTP et vérifier que l’expéditeur est autorisé à y envoyer des messages. Préparer hors Git, sous root, un fichier JSON UTF-8 à clés suivantes dans `/etc/aw-private-web/smtp.json`, propriétaire root, permissions 0600. Éviter la ligne de commande et les journaux pour toute valeur secrète.

| Clé | Valeur fournie par le pilote |
| --- | --- |
| host | Nom DNS du relais |
| port | Port SMTP numérique du fournisseur |
| tls | `starttls` ou `implicit` selon le port |
| username | Identifiant du relais |
| password | Secret SMTP ou mot de passe applicatif |
| from | Adresse simple et vérifiée de l’expéditeur |
| admin | Adresse destinataire des avis de nouvelle demande |

Le contact public de suppression est choisi séparément, via `AW_ACCESS_CONTACT`. Recueillir l’accord pour l’afficher. Configurer la conservation des sauvegardes et du relais avant ouverture. Le formulaire précise la durée en base active. Examiner quotidiennement les demandes en attente et les envois échoués. Vérifier l’identité du demandeur d’effacement par le canal privé avant suppression.

## Préparer le candidat

1. Rejouer la pile éphémère décrite plus bas. Sur une copie privée et protégée de qualification, vérifier qu’aucune paire de comptes ne partage déjà un e-mail non vide, en groupant par `lower(email)`. La migration s’arrête en cas de doublon. Résoudre chaque collision avec le propriétaire. Préserver la clé de signature et la base existantes.
2. Mettre en staging, depuis la révision revue appartenant à root, les fichiers de l’autorité, **tout** le paquet Python `infra/private-web/access_requests/` (commandes et migrations incluses), les templates de ce lot et le script `manage` dans `/opt/aw-private-web/` avec les mêmes chemins relatifs. Installer les quatre fichiers `aw-private-access-{mail,purge}.{service,timer}` sous `/etc/systemd/system/`. Le processus SMTP reçoit le credential au lancement via `LoadCredential`. Lui seul a besoin d’une sortie DNS/SMTP. La passerelle garde son espace réseau privé.
3. En fenêtre de maintenance, retirer le trafic, effectuer une sauvegarde cohérente hors ligne et restreinte, puis lancer les migrations avec le nouveau code. Pour les opérations Django ci-dessous, partir du répertoire d’installation. L’identité est celle du service, avec sa base SQLite dans le répertoire d’état existant.

   ```sh
   cd /opt/aw-private-web
   runuser -u aw-private-auth -- env DJANGO_SETTINGS_MODULE=settings python3 -m django migrate --noinput
   runuser -u aw-private-auth -- env DJANGO_SETTINGS_MODULE=settings python3 -m django migrate --check
   ./manage staff Parisclement
   ```

   Le terminal doit être privé pour attribuer ou retirer le rôle. La commande équivalente sous l’identité de service est `python3 accounts.py staff Parisclement` avec `DJANGO_SETTINGS_MODULE=settings`. Retrait explicite avec `./manage staff Parisclement --revoke`. L’ajout et le retrait historique de comptes restent disponibles.
4. Dans un drop-in de `aw-private-auth.service`, section `[Service]`, mettre `Environment=AW_ACCESS_OPEN=1` et `Environment=AW_ACCESS_CONTACT=adresse-validée` (remplacer par le contact public). `Environment=AW_ACCESS_NOTIFY_ADMIN=0` désactive seulement l’avis de nouvelle demande. La valeur par défaut est 1. Activer le rendu nginx du candidat avec les routes exactes de demande et de gestion, les zones de limitation et les en-têtes reconstruits du [frontal](../../infra/private-web/nginx.conf).
5. Exécuter `systemctl daemon-reload`, redémarrer l’autorité puis le frontal loopback approuvé. Le précontrôle de l’unité lance `nginx -t` sur la configuration rendue. Vérifier les permissions des sockets. Exécuter `systemctl enable --now aw-private-access-mail.timer aw-private-access-purge.timer`. Vérifier les deux prochains déclenchements avec `systemctl list-timers 'aw-private-access-*'`. Le minuteur de courrier relève au plus 50 notifications par passage, avec délai SMTP de 5 secondes par opération. Le minuteur de purge efface les refus arrivés à 30 jours à son passage horaire, ainsi que les compteurs expirés.
6. Sur le candidat HTTPS et avec une boîte de recette autorisée, ouvrir la page publique et demander un accès. Vérifier la notification administrative, la connexion refusée en attente et le message générique avec un mauvais mot de passe. Suivre le lien /admin/acces, approuver, vérifier le courrier puis le catalogue. Révoquer et vérifier le refus dans deux sessions déjà ouvertes. Refuser une autre demande, vérifier le courrier et l’historique. Supprimer les identités de recette. Après feu vert, reprendre la même configuration sur l’instance de frontal active avec `systemctl restart aw-private-edge@online` si c’est l’instance identifiée par le pilote. Recontrôler le domaine et les chemins protégés.
7. Si un message échoue, vérifier le minuteur, l’adresse, la résolution DNS, TLS et l’authentification du relais. Les journaux n’ont pas besoin du contenu des demandes. Corriger le credential puis, depuis « Tous les comptes », choisir « Renvoyer les e-mails non envoyés ». Une interruption pendant l’envoi peut laisser une remise incertaine ; le passage suivant la signale comme échouée. Vérifier auprès du relais avant renvoi. « E-mail envoyé » signifie accepté par le relais.

## Recette isolée

Sur le poste de qualification, installer le lockfile puis construire Next avec le mode privé. Le test démarre nginx, Gunicorn et Next en loopback avec des sockets, une clé et une base temporaires. Le courrier est inspecté dans le backend mémoire Django. Le produit de test utilise le backend de fixtures offline déjà qualifié sur 3210.

```sh
pnpm install --frozen-lockfile
NEXT_PUBLIC_PRIVATE_WEB=1 pnpm exec turbo run build --filter=@auto-world/web
python3 infra/private-web/test/access.py
PRIVATE_WEB_NGINX=/opt/aw-private-web/bin/nginx PRIVATE_WEB_EVIDENCE="$PWD/test-results/TASK-0220" python3 infra/private-web/test/stack.py access
```

## Retour au terminal seul

1. Donner à `AW_ACCESS_OPEN` la valeur 0 et redémarrer l’autorité. Les deux routes répondent 404, les liens publics disparaissent. Revenir aux règles nginx antérieures puis valider et redémarrer le frontal concerné. Vérifier la connexion d’un ancien membre et le refus d’un compte en attente.
2. Exécuter `systemctl disable --now aw-private-access-mail.timer` et arrêter le service mail en cours si nécessaire. Examiner les notifications encore en file avant une réouverture. Retirer le rôle via `./manage staff Parisclement --revoke`. Conserver l’autorité migrée et le minuteur de purge pour respecter la rétention. Les utilisateurs approuvés restent membres, les refusés et révoqués restent inactifs.
3. Pour un rollback binaire complet, conserver une copie privée du runtime de maintenance migré pour la purge. Les tables additives peuvent rester en base. Le trigger SQLite nettoie la demande, les décisions et les notifications lors d’un retrait par l’ancien registre Django. Pour effacer des demandes et leurs comptes, inventorier les identités puis exécuter `./manage remove IDENTIFIANT` pour chacune après accord. Conserver la liste des effacements jusqu’à expiration des sauvegardes concernées. Éviter toute restauration en bloc d’une ancienne base qui rétablirait des sessions, des accès révoqués ou des comptes effacés.
