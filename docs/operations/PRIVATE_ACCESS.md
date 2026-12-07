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

## 1. Geler le candidat et préparer le plan hors ligne

Le pilote et le propriétaire choisissent la fenêtre. Utiliser un checkout propre du **merge accepté sur main**, détenu par root avec tous ses parents, et un shell Bash root avec `set -euo pipefail`. Vérifier le SHA, l’arbre de la PR, les trois workflows d’admission et la décision du propriétaire. Relever avec `autofind-release status` le SHA et le build actifs. Suspendre les demandes de publication, préparation, renouvellement TLS et rollback pendant la fenêtre en coordination avec leurs opérateurs. Exiger un journal de transaction absent, une instance loopback inactive et un état sain du catalogue. Ce protocole est qualifié pour le prédécesseur construit depuis les sources, avec profil UI et favoris, observé le 7 décembre. Vérifier ces identités de nouveau. Un prédécesseur issu d’un bundle exige une qualification de restauration de ses anciens settings avant la fenêtre.

```bash
SHA=$(git rev-parse HEAD)
test "$SHA" = "$(git rev-parse origin/main)"
test -z "$(git status --porcelain)"
test ! -e /var/lib/aw-private-publish/private/transaction.json
CODE=/usr/local/libexec/aw-private-publish
TOOLS=$PWD/docs/operations/private-access
STATE=/var/lib/aw-private-publish
OLD=$(python3 -c 'import json; d=json.load(open("/opt/aw-private-product/INSTALLATION.json")); assert "catalogBundle" not in d; print(d["sourceSha"])')
test "$OLD" != "$SHA"
umask 077
B=/root/aw-publisher-backup-$(date -u +%Y%m%dT%H%M%SZ)
mkdir -m 0700 "$B" "$B/before"
F=$B/candidate
exec 8<"$STATE/operator.lock" 9<"$STATE/private/lock"
flock -n -x 8
flock -n -x 9
python3 -I -B "$TOOLS/stage-host.py" "$SHA" "$F"
git show "$SHA:infra/private-web/nginx.conf" > "$B/member.conf"
echo "77a91a7a7d9698dee07c4e2db2a5c019f35488a5b6d9cabd738def50aa3f001e  $B/member.conf" | sha256sum -c -
```

[Diff unifié exact du publisher](private-access/publisher.patch) et [générateur du plan](private-access/stage-host.py). Le générateur applique `patch -p1 --fuzz=0` à des copies dont les cinq empreintes initiales sont vérifiées. Il calcule les `installedFileDigests` de settings.py, accounts.py, manage, du paquet Python, des templates supplémentaires, des unités et du fragment auth depuis les octets à installer. Pour obtenir le diff JSON exact après fusion, exécuter la comparaison ci-dessous. Relire le diff avant installation. La clé `accessRuntimeRevision` autorise les chemins du delta précis avec le même blob et le même mode que sur le SHA accepté. Les descendants passent encore par la décision GitHub du propriétaire et les workflows. Requalifier tout changement ultérieur de ces fichiers.

```bash
P=/etc/aw-private-publish/policy.json
diff -u <(python3 -m json.tool --sort-keys "$P") <(python3 -m json.tool --sort-keys "$F$P") > "$B/policy.diff" || test "$?" -eq 1
less "$B/policy.diff"
(cd "$F"; find . -type f -print | sort) > "$B/files"
while IFS= read -r f; do
  target=${f#.}
  if test -e "$target"; then
    test -f "$target"
    test ! -L "$target"
    cp -a --parents "$target" "$B/before/"
  else
    echo "$target" >> "$B/absent"
  fi
done < "$B/files"
python3 -I -B "$TOOLS/rehearse-edge.py" "$F$CODE" "$B/member.conf"
```

Ce premier essai utilise le vrai `select(LIVE)`, le futur `member_only` et deux appels à `activate` dans des répertoires temporaires. Il doit réussir **avant tout changement du frontal**. Le modèle nginx **installé** et son pin restent `a38ad1828ed2997b43ae0040abd1189350699404892d9dfa593ca1e40b50bb3a`. Le renderer hôte démarre avec ces octets. Le publisher choisit ensuite le modèle du *produit scellé*, vérifie les renderers, ferme la recette et conserve également la prise en charge du modèle membre précédent `7c834212…`. La comparaison du nouveau SHA-256 est couverte par `test/recette_edge.py`.

La première bascule utilise la construction depuis les sources. Le publisher livre gateway.py, launch.html et access.html par sa transaction. Le pilote installe les compléments d’autorité vérifiés. `catalog_stack.py` compare le paquet, les templates complémentaires et les settings du produit archivé aux fichiers installés avant de démarrer la pile de qualification. Une livraison coordonnée suivant l’ancien format de `catalogue_bundle.py` omet ces compléments et échoue à cette comparaison. Pour automatiser leurs futures mises à jour, étendre le manifeste fermé du bundle et son producteur avec ces chemins, leur mode et leur blob Git, les installer et restaurer dans le participant transactionnel avec gateway.py, puis tester un échec au milieu de l’échange. Conserver les profils des anciens bundles pour leur restauration.

### Vérifier l’admission avant d’interrompre le trafic

La politique lue le 7 décembre refuse **déjà le parent** `origin/main@80258047` (même refus après intégration de `94232f0e`) au contrôle de périmètre Git, avec `descendant changes qualified acquisition scope`. Le blob protégé de `.gitattributes` est passé de `a14fe6c8` à `b7ac7019` hors de TASK-0220. Le contrôle indépendant des workflows renvoie aussi `catalogue workflow definitions changed` sur l’arbre `3108466846f6b88eefa99405f8978ef267d6e065`. Le pilote doit obtenir la requalification distincte de ces deux références du parent. Tant que ce contrôle échoue, garder le catalogue en service, libérer les deux verrous et clore la répétition. Toute nouvelle version des cinq scripts examinés exige de rejouer le diff et de mesurer les empreintes correspondantes avant utilisation.

Depuis le checkout root complet avec l’historique des profils, exercer la politique **proposée** sans toucher au miroir privé ni contacter GitHub. Le résultat doit confirmer le contrat favoris avec la nouvelle passerelle. Les contrôles GitHub, les sondes du catalogue et le SHA fusionné seront ensuite vérifiés par le vrai `prepare`.

```bash
python3 -I -B - "$F" "$SHA" "$(git rev-parse --absolute-git-dir)" <<'PYTHON'
import json, sys
from pathlib import Path
stage, sha, repository = sys.argv[1:]
code = "/usr/local/libexec/aw-private-publish"
sys.path[:0] = [stage + code, code]
from admission import Admission
from catalog_functional import classify, FAVORITES
policy = json.loads(Path(stage + "/etc/aw-private-publish/policy.json").read_bytes())
admission = Admission(policy, Path(repository))
tree = admission._tree(sha)
admission._catalog_workflows(sha)
catalog = admission._ui_release(sha, tree, policy["catalogUiDelegation"], policy["catalogRelease"])
assert classify({"sourceSha": sha, "sourceTree": tree, "catalogFunctionalWebTree": admission._blob(sha, "apps/web"),
                 "admission": {"sha": sha, "tree": tree, "catalogRelease": catalog}}, sha) == FAVORITES
PYTHON
```

## 2. Retirer le trafic et installer les fichiers prévus

Au pare-feu **amont** du VPS, enregistrer les règles initiales puis suspendre les entrées TCP 80/443 IPv4 **et** IPv6 vers ce frontal. Confirmer l’échec depuis un réseau externe et le succès de la sonde catalogue depuis l’hôte. Préserver SSH, loopback et les autres services. Si ces ports sont partagés, employer le mode maintenance de l’entrée dédiée au domaine. Garder la maintenance jusqu’à la fin de la recette ou du retour arrière. Le publisher a besoin d’un ancien catalogue sain pour sa transaction.

Arrêter brièvement l’autorité et le frontal pour la sauvegarde SQLite (clé et éventuels journaux inclus). Les garder hors trafic pendant le reste de la fenêtre. Qualifier les éventuels doublons `lower(email)` sur la copie privée et résoudre toute collision avec le propriétaire. Tester les migrations sur une **copie** de cette sauvegarde avant de migrer la base active. Conserver les identifiants de session et la clé. Sauvegarder et vérifier l’absence initiale des fichiers de configuration spécifiques ci-dessous avant de les créer.

```bash
systemctl stop aw-private-edge@online aw-private-auth
cp -a /var/lib/aw-private-auth "$B/auth-before"
# Restaurer immédiatement le prédécesseur hors trafic pour ses sondes.
systemctl start aw-private-edge@online
python3 - "$B/auth-before/auth.sqlite3" <<'PYTHON'
import sqlite3, sys
from pathlib import Path
with sqlite3.connect(Path(sys.argv[1]).as_uri() + "?mode=ro", uri=True) as db:
    duplicates = db.execute("SELECT COUNT(*) FROM (SELECT lower(email) FROM auth_user WHERE email <> '' "
                            "GROUP BY lower(email) HAVING count(*) > 1)").fetchone()[0]
    assert duplicates == 0, "Doublons d’adresses à résoudre avant migration"
    owner = db.execute("SELECT is_active,is_staff FROM auth_user WHERE username=?", ("Parisclement",)).fetchone()
    assert owner and owner[0], "Compte du propriétaire absent ou inactif"
    print("Rôle staff avant migration :", bool(owner[1]))
PYTHON
for f in /etc/aw-private-web/{access.env,access-retention.env,smtp.json} \
         /etc/systemd/system/aw-private-access-mail.service.d/relay.conf; do
  if test -e "$f"; then cp -a --parents "$f" "$B/before/"; else echo "$f" >> "$B/absent"; fi
done
# Ordre déterministe : installer la politique seulement après ses fichiers.
while IFS= read -r f; do
  target=${f#.}
  if test "$target" = "$P"; then continue; fi
  parent=$(dirname "$target")
  if ! test -d "$parent"; then install -d -m 0755 "$parent"; fi
  install -m "$(stat -c %a "$F/$f")" "$F/$f" "$target.new-0220"
  mv -T "$target.new-0220" "$target"
done < "$B/files"
install -m 0444 "$F$P" "$P.new-0220"
mv -T "$P.new-0220" "$P"
```

Ne pas installer le nginx.conf du dépôt dans /opt. Ne pas copier à la main gateway.py, access.html ou launch.html. Laisser `/run/systemd/generator/aw-private-auth.service.d/catalog.conf` et sa source générée sous le contrôle du publisher. Un drop-in dans /etc ou /run sur l’unité auth fait échouer `verify_boundary`. Le fragment principal épinglé ajoute deux `EnvironmentFile` facultatifs. `access.env` (root:root 0600) porte initialement `AW_ACCESS_OPEN=0`, `AW_ACCESS_CONTACT`, `AW_ACCESS_CONTROLLER` **[identité et coordonnées du responsable à compléter]** et `AW_ACCESS_LEGAL_BASIS` **[base et intérêt poursuivi à valider par le propriétaire]**. Compléter au besoin les destinataires, transferts et droits propres au relais avant l’ouverture. [Indications de la CNIL](https://www.cnil.fr/fr/passer-laction/rgpd-exemples-de-mentions-dinformation). Le fichier commun `access-retention.env` précise `AW_ACCESS_RETENTION_DAYS=30` pour l’autorité et le minuteur de purge. Les plafonds par défaut sont de 200 demandes en attente et 20 avis administratifs par heure (`AW_ACCESS_PENDING_LIMIT`, `AW_ACCESS_ADMIN_HOURLY_LIMIT`). Désactivation des avis avec `AW_ACCESS_NOTIFY_ADMIN=0`. Pour un ancien compte terminal sans adresse enregistrée, aucun avis de collision ne peut être acheminé. Ne jamais utiliser pour cet avis une adresse proposée par un tiers.

Préparer le credential SMTP décrit plus haut. Dans `/etc/systemd/system/aw-private-access-mail.service.d/relay.conf`, mettre `[Service]` et `IPAddressAllow=` suivi des seules adresses IPv4/IPv6 du relais, et du résolveur strictement nécessaire si DNS sur IP. Valider le nom TLS et les changements d’adresses avec le fournisseur. Les minuteurs restent arrêtés.

```bash
systemctl daemon-reload
systemctl show aw-private-auth -p DropInPaths -p NeedDaemonReload
cd /opt/aw-private-web
# Une copie de travail privée accessible seulement à l’identité de service.
trial=$(mktemp -d /var/tmp/aw-access-XXXXXXXX)
cp -a "$B/auth-before/." "$trial/"
chown -R aw-private-auth:aw-private-auth "$trial"
runuser -u aw-private-auth -- env PRIVATE_WEB_STATE="$trial" DJANGO_SETTINGS_MODULE=settings \
    PYTHONDONTWRITEBYTECODE=1 python3 -m django migrate --noinput
rm -r -- "$trial"
systemctl stop aw-private-edge@online aw-private-auth
runuser -u aw-private-auth -- env DJANGO_SETTINGS_MODULE=settings PYTHONDONTWRITEBYTECODE=1 python3 -m django migrate --noinput
runuser -u aw-private-auth -- env DJANGO_SETTINGS_MODULE=settings PYTHONDONTWRITEBYTECODE=1 python3 -m django migrate --check
systemctl start aw-private-edge@online
flock -u 9
flock -u 8
runuser -u autoworld -- autofind-release prepare "$SHA"
autofind-release status
python3 -I -B "$TOOLS/rehearse-edge.py" "$CODE" "$B/member.conf" --prepared "$SHA"
```

Exiger le reçu **PREPARED** du SHA demandé, les sondes du catalogue et le succès de ce second essai : il compare cette fois `catalog-stage` (la même fonction `select`) à l’intégralité du modèle attendu. Un refus d’admission, une différence d’empreinte ou une demande concurrente interrompt la bascule. Ne jamais réécrire un reçu.

## 3. Basculer et recetter avant restitution du trafic

```bash
runuser -u autoworld -- autofind-release publish "$SHA"
autofind-release status
test "$(python3 -c 'import json; print(json.load(open("/opt/aw-private-product/INSTALLATION.json"))["sourceSha"])')" = "$SHA"
/opt/aw-private-web/manage staff Parisclement
# Éditer access.env sous root : AW_ACCESS_OPEN=1, contact et mentions validés.
systemctl restart aw-private-auth
systemctl start aw-private-edge@online
systemctl is-active aw-private-auth aw-private-edge@online
```

Exiger le reçu PUBLISHED et le bon build. Sur la connexion HTTPS locale avec le bon SNI (`curl --resolve autofind.tech:443:127.0.0.1 https://autofind.tech/acces/demande`), vérifier réception neutre, échec générique de connexion, session antérieure du propriétaire, refus de /admin/acces au membre, confirmation des décisions, catalogue et favoris. Le redémarrage de l’autorité peut arrêter son frontal dépendant, d’où son démarrage explicite. Autoriser les courriers de recette vers des boîtes contrôlées seulement après accord du propriétaire. Activer les timers avec `systemctl enable --now aw-private-access-{mail,purge}.timer`, vérifier les échéances et une remise de chaque type. Un échec apparaît dans « Tous les comptes » et se reprogramme après correction du relais. Supprimer les seules identités de recette. Rétablir les règles réseau sauvegardées, puis vérifier par IPv4 et IPv6 le catalogue protégé et la demande.

## 4. Revenir au prédécesseur

Retirer à nouveau le trafic externe. Mettre `AW_ACCESS_OPEN=0`, désactiver les deux minuteurs avec `systemctl disable --now aw-private-access-{mail,purge}.timer`, arrêter les deux services oneshot et redémarrer auth puis edge. Relever les admissions, révocations et effacements survenus depuis la bascule. La révocation est définitive pour cette identité, les sessions sont supprimées. Pour le retour au terminal seul, la base migrée et le minuteur de purge peuvent rester en service.

Pour la restauration binaire, enlever le rôle nouvellement attribué si le compte ne le possédait pas déjà. Si le nouveau produit a été publié, exécuter `runuser -u autoworld -- autofind-release rollback` avec le nouveau publisher et ses deux formats encore disponibles. Pour une interruption avant toute installation, il suffit de rendre le trafic et les verrous après contrôle de santé. En présence du journal d’une transaction interrompue, laisser la commande le récupérer, lire le résultat et vérifier le SHA avant toute autre action. Si la préparation seule avait échoué et que OLD est toujours servi, conserver le produit courant. Vérifier le SHA/build du prédécesseur. Sous les deux verrous repris comme en étape 1, arrêter le frontal et l’autorité, restaurer uniquement les fichiers inventoriés et leurs modes, puis les empreintes antérieures.

```bash
flock -n -x 8
flock -n -x 9
test ! -e "$STATE/private/transaction.json"
test "$(python3 -c 'import json; print(json.load(open("/opt/aw-private-product/INSTALLATION.json"))["sourceSha"])')" = "$OLD"
systemctl stop aw-private-edge@online aw-private-auth
while IFS= read -r path; do rm -f -- "$path"; done < "$B/absent"
while IFS= read -r -d '' original; do
  target=${original#"$B/before"}
  cp -a -- "$original" "$target.restore-0220"
  mv -T -- "$target.restore-0220" "$target"
done < <(find "$B/before" -type f -print0)
systemctl daemon-reload
systemctl start aw-private-edge@online
systemctl is-active aw-private-auth aw-private-edge@online
flock -u 9
flock -u 8
```

Recontrôler le catalogue et les favoris, le refus anonyme et l’absence du formulaire. Vérifier la frontière du publisher en préparant le prédécesseur admis, puis restituer le trafic. Conserver la base migrée en place et planifier avec le pilote l’effacement des demandes résiduelles à leur échéance au moyen du runtime de maintenance qualifié ou par `manage remove`. Restaurer une base ancienne pourrait rétablir un accès révoqué. La sauvegarde hors ligne reste privée, avec une date d’expiration définie par le propriétaire.

## Recette isolée

Sur le poste de qualification, installer le lockfile puis construire Next avec le mode privé. Le test démarre nginx, Gunicorn et Next en loopback avec des sockets, une clé et une base temporaires. Le courrier est inspecté dans le backend mémoire Django. Le produit de test utilise le backend de fixtures offline déjà qualifié sur 3210.

```sh
pnpm install --frozen-lockfile
NEXT_PUBLIC_PRIVATE_WEB=1 pnpm exec turbo run build --filter=@auto-world/web
python3 infra/private-web/test/access.py
PRIVATE_WEB_NGINX=/opt/aw-private-web/bin/nginx PRIVATE_WEB_EVIDENCE="$PWD/test-results/TASK-0220" python3 infra/private-web/test/stack.py access
```
