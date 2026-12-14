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

## 1. Geler le candidat et sauvegarder le publisher

Le pilote et le propriétaire choisissent la fenêtre. Utiliser un checkout propre du **SHA accepté sur main**, détenu par root avec tous ses parents, et un shell Bash root. Vérifier le SHA, l’arbre de la PR, les workflows d’admission et la décision du propriétaire. Relever avec `autofind-release status` le SHA et le build actifs. Suspendre les demandes de publication, préparation, renouvellement TLS et rollback pendant la fenêtre en coordination avec leurs opérateurs. Exiger un journal de transaction absent, une instance loopback inactive et un état sain du catalogue.

Ce protocole est mesuré sur le publisher installé le 8 décembre 2026 à 18:15 UTC par la PR 402 et sur le prédécesseur servi `f356b8dc56b262c3418ec4798bb3cc5175b68077`, construit depuis les sources sous le contrat `member-analyser` (build `YVl4400Cpkq2k2FTW9M92`). Un prédécesseur plus récent doit garder la gateway `4877a86d…` et être un ancêtre du candidat. Un autre état du publisher, de sa politique ou du prédécesseur arrête la procédure : remesurer les empreintes de `stage-host.py` et du banc, puis faire relire le nouveau diff. Un prédécesseur issu d’un bundle exige une qualification de restauration de ses anciens settings avant la fenêtre.

| Fichier installé | SHA-256 avant | SHA-256 après `publisher.patch` |
| --- | --- | --- |
| `catalog_edge.py` | `5160d6e8a984d7433ea2ef738b422975efab1da6e2d9683918381b51c5f61608` | `8dce529a17b2eacf356a66cf913af016dd59836e0f96d68c50d4e107238c5e0f` |
| `catalog_stack.py` | `6a8dee579de59868fa075783c0d05fad200c6836f0159d9e8b2daa055a50acb5` | `a1373e89959bc3045f40e2fd6ec99a2a0e3f4cba0df35d7f8be39080966d153f` |
| `stage.py` | `de4fdbfaccd37d87b287f4d246d22220c73b8bad3d4b5c1c980c8555451e157d` | `5a8cca2a2c564d9dabb179c4e0e7947c9f85b1fc1dbd1fa9ba2ab3180a50e24c` |
| `admission.py` | `1d93b2d23720b62f9d4e3b1c747a39b41079e8e2c05138c1cc809f985ce5a7d8` | `d01db3cdc06435c63855abafb5f6dad1f0290341b302d4d6fee150816d2ba1f0` |
| `catalog_functional.py` | `aa7e6f9e10474ef19e2141a2feb130f0fb073e49b624bd7aa9147c049948513c` | `f6f04012fa0fc922a02dd600822a5ac7b987a7bc5713bcaf1962bd72a925aac2` |
| `policy.json` | `cf217367fe41c6af0f11739a122f34a782437228baa694bcecd4f32372c7e387` | Calculée par `stage-host.py` depuis le SHA accepté |

Les autres modules du publisher ne changent pas. Le diff classe la gateway de cette PR (blob `bce1f2d71b4a78e941ea43ffd5db4179c773ad77`) sous `member-analyser`. Les sondes `memberAnalyser`, `parkingPreview` et `sessionFavorite` restent donc exigées par `catalog_check.py` et `publisher.py`. Le modèle membre reconnu par `catalog_edge.py` devient `23e949be…`, celui du `nginx.conf` de la PR. Le format précédent `7c834212…`, servi par le prédécesseur, reste accepté. Les gateways antérieures conservent leur contrat.

### Si le SHA à publier descend du merge

Le 14 décembre, le SHA publié était `875b34b0`, descendant du merge `8b3171ae` de la PR 397. Garder le merge comme ancre `ACTIVATION` pour le banc et `stage-host.py`, qui calcule le delta depuis le premier parent. Pour un descendant, vérifier son ascendance et l’absence de différence sur `infra/private-web` et sur l’outillage exécuté depuis `docs/operations/private-access`, modes compris. En cas d’écart, arrêter et requalifier le lot. Garder le SHA réellement choisi pour l’admission, la préparation, la publication et les reçus.

```bash
set -euo pipefail
SHA=$(git rev-parse HEAD)
test "$SHA" = "$(git rev-parse origin/main)"
ACTIVATION=8b3171ae96fde1e958ac19ef57d37b600a1a6006
git merge-base --is-ancestor "$ACTIVATION" "$SHA"
git diff --exit-code "$ACTIVATION" "$SHA" -- infra/private-web
git diff --exit-code "$ACTIVATION" "$SHA" -- docs/operations/private-access
test -z "$(git status --porcelain)"
test "$(git rev-parse "$SHA:infra/private-web/gateway.py")" = bce1f2d71b4a78e941ea43ffd5db4179c773ad77
test ! -e /var/lib/aw-private-publish/private/transaction.json
CODE=/usr/local/libexec/aw-private-publish
P=/etc/aw-private-publish/policy.json
TOOLS=$PWD/docs/operations/private-access
STATE=/var/lib/aw-private-publish
umask 077
B=/root/aw-publisher-backup-$(date -u +%Y%m%dT%H%M%SZ)
mkdir -m 0700 "$B" "$B/before" "$B/publisher"
F=$B/candidate
exec 8<"$STATE/operator.lock" 9<"$STATE/private/lock"
flock -n -x 8
flock -n -x 9
test ! -e "$STATE/private/transaction.json"
```

Sous les verrous, enregistrer l’identité du produit actif dans le dossier privé de la fenêtre.

```bash
cat > "$B/identite.py" <<'PYTHON'
import json
from pathlib import Path
record = json.loads(Path("/opt/aw-private-product/INSTALLATION.json").read_bytes())
assert "catalogBundle" not in record
identity = {key: record[key] for key in ("sourceSha", "buildId")}
assert all(isinstance(value, str) and value for value in identity.values())
print(json.dumps(identity, sort_keys=True))
PYTHON
python3 -I -B "$B/identite.py" > "$B/predecesseur.json"
OLD=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["sourceSha"])' "$B/predecesseur.json")
```

```bash
# Prédécesseur construit depuis les sources sous member-analyser, ancêtre du candidat.
test "$(git rev-parse "$OLD:infra/private-web/gateway.py")" = 4877a86d9a508fcec3ab4f8ae7e4fbef2b75300c
git merge-base --is-ancestor "$OLD" "$SHA"
# Copie intégrale des modules et de la politique, avec leurs empreintes.
cp -a "$CODE"/*.py "$CODE"/*.cjs "$B/publisher/"
cp -a "$P" "$B/policy.json"
sha256sum "$CODE"/*.py "$CODE"/*.cjs "$P" > "$B/publisher.sha256"
echo "cf217367fe41c6af0f11739a122f34a782437228baa694bcecd4f32372c7e387  $P" | sha256sum --strict -c -
# Publier le chemin complet sans écraser celui d’une fenêtre précédente.
printf '%s\n' "$B" > "$B/B.txt"
chmod 0600 "$B/B.txt"
ln -T "$B/B.txt" /root/aw-access-0220-B.txt
printf '%s\n' "$B"
```

Le fichier `/root/aw-access-0220-B.txt` (root, 0600) pointe vers la sauvegarde de la fenêtre. Un chemin déjà consigné bloque une nouvelle activation. Si le terminal se ferme, vérifier la maintenance et les opérations en cours, puis ouvrir un nouveau Bash root et reprendre à l’étape 5. Ne pas relancer l’étape 1. Après clôture validée de la fenêtre, retirer uniquement le lien `/root/aw-access-0220-B.txt`. Conserver le répertoire privé et son `B.txt`.

## 2. Répéter à blanc sur des copies

En cas d’abandon à cette étape, confirmer qu’aucune installation n’a commencé. Avant de clore la fenêtre, vérifier le lien avec `test /root/aw-access-0220-B.txt -ef "$B/B.txt"` puis retirer uniquement `/root/aw-access-0220-B.txt` pour libérer la prochaine fenêtre. Conserver la sauvegarde et son `B.txt`. Si le shell a été fermé, relire d’abord le pointeur comme à l’étape 5, sans lancer de rollback.

Ces commandes lisent l’hôte et n’écrivent que dans `$B` et dans un répertoire temporaire. Réserver `AW_ACCESS_FIXTURE` à la répétition hors hôte avec une copie de confiance de l’état antérieur. Le banc refuse d’associer `AW_ACCESS_SHA` aux sélecteurs de fusion simulée `AW_ACCESS_MAIN` et `AW_ACCESS_REVISION`. Elles doivent toutes réussir **avant tout retrait de trafic**.

```bash
AW_ACCESS_SHA="$ACTIVATION" env -u AW_ACCESS_FIXTURE python3 -I -B tests/private-access-activation.py
python3 -I -B "$TOOLS/stage-host.py" "$ACTIVATION" "$F"
git show "$SHA:infra/private-web/nginx.conf" > "$B/member.conf"
echo "23e949be2b91365f6727f37c36cd08bb72e0d8e3b1f9a000f4589e8b7e8a930b  $B/member.conf" | sha256sum --strict -c -
python3 -I -B "$TOOLS/rehearse-edge.py" "$F$CODE" "$B/member.conf"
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
(cd "$F" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$B/after.sha256"
```

La répétition de restauration utilise Bash et Bubblewrap (`bwrap`) sur Linux pour isoler les copies et simuler les services. Le [banc](../../tests/private-access-activation.py) copie le publisher, la politique et les fichiers d’autorité installés. Il applique `publisher.patch` à blanc avec `--fuzz=0` et refuse tout décalage. Il exécute ensuite `stage-host.py` sur la copie et vérifie chaque empreinte préparée. Il rejoue aussi l’admission de la politique proposée, le contrat fonctionnel, le rendu nginx temporaire, puis deux restaurations de la copie dans un nouveau shell, après échec de préparation et après publication simulée. [Diff unifié exact du publisher](private-access/publisher.patch) et [générateur du plan](private-access/stage-host.py). Le générateur vérifie l’empreinte de la politique et des cinq modules avant le diff, ainsi que celles des modules après. Il contrôle aussi le modèle nginx et la gateway du SHA, et l’inventaire Django recopié par `stage.py` et `catalog_stack.py`. Il calcule les `installedFileDigests` de settings.py, accounts.py, manage, du paquet Python, des templates supplémentaires, des unités et du fragment auth depuis les octets à installer.

Relire le diff JSON. Il ne doit contenir que `accessRuntimeRevision`, les cinq `publisherDigests` du tableau et les `installedFileDigests` des fichiers ajoutés ou remplacés. Le pin de `/opt/aw-private-web/nginx.conf` reste `a38ad1828ed2997b43ae0040abd1189350699404892d9dfa593ca1e40b50bb3a`. La clé `accessRuntimeRevision` autorise les chemins du delta précis avec le même blob et le même mode que sur le SHA accepté. Les descendants passent encore par la décision GitHub du propriétaire et les workflows. Requalifier tout changement ultérieur de ces fichiers.

`rehearse-edge.py` utilise le vrai `select(LIVE)`, le futur `member_only` et deux appels à `activate` dans des répertoires temporaires. Le modèle nginx **installé** et son pin ne changent pas. Le renderer hôte démarre avec ces octets. Le publisher choisit ensuite le modèle du *produit scellé*, vérifie les renderers et ferme la recette. La comparaison du nouveau SHA-256 est couverte par `test/recette_edge.py`.

La première bascule utilise la construction depuis les sources. Le publisher livre gateway.py, launch.html et access.html par sa transaction. Le pilote installe les compléments d’autorité vérifiés. `catalog_stack.py` compare le paquet, les templates complémentaires et les settings du produit archivé aux fichiers installés avant de démarrer la pile de qualification. Une livraison coordonnée suivant l’ancien format de `catalogue_bundle.py` omet ces compléments et échoue à cette comparaison. Pour automatiser leurs futures mises à jour, étendre le manifeste fermé du bundle et son producteur avec ces chemins, leur mode et leur blob Git, les installer et restaurer dans le participant transactionnel avec gateway.py, puis tester un échec au milieu de l’échange. Conserver les profils des anciens bundles pour leur restauration.

### Vérifier l’admission avant d’interrompre le trafic

La politique installée admet le prédécesseur après la requalification de la PR 400 et l’analyseur de la PR 402. Elle refuse le SHA de cette PR avec `protected private web change refused`, car il modifie des fichiers d’autorité. La politique proposée lève ce refus pour les seuls chemins de `accessRuntimeRevision`. Depuis le checkout root, exercer les deux politiques sans toucher au miroir privé ni contacter GitHub. Le contrôle GitHub, les sondes du catalogue et le SHA fusionné seront ensuite vérifiés par le vrai `prepare`. Si un contrôle de cette section échoue, garder le catalogue en service, libérer les deux verrous (`flock -u 9; flock -u 8`) et clore la répétition.

```bash
python3 -I -B - "$F" "$SHA" "$(git rev-parse --absolute-git-dir)" <<'PYTHON'
import json, sys
from pathlib import Path
stage, sha, repository = sys.argv[1:]
code = "/usr/local/libexec/aw-private-publish"
sys.path[:0] = [stage + code, code]
from admission import Admission
from catalog_functional import classify, ANALYSER
policy = json.loads(Path(stage + "/etc/aw-private-publish/policy.json").read_bytes())
admission = Admission(policy, Path(repository))
tree = admission._tree(sha)
admission._catalog_workflows(sha)
catalog = admission._ui_release(sha, tree, policy["catalogUiDelegation"], policy["catalogRelease"])
assert classify({"sourceSha": sha, "sourceTree": tree, "catalogFunctionalWebTree": admission._blob(sha, "apps/web"),
                 "admission": {"sha": sha, "tree": tree, "catalogRelease": catalog}}, sha) == ANALYSER
print("Contrat member-analyser sous la politique proposée")
PYTHON
```

Exécuter le contrôle négatif dans un nouvel interpréteur. Vérifier tous les modules épinglés par la politique installée avant de charger le code, y compris les dépendances importées à la demande. Le préfixe de cache écarte les fichiers `.pyc` locaux.

```bash
python3 -I -B -X pycache_prefix=/nonexistent - "$CODE" "$P" "$SHA" "$(git rev-parse --absolute-git-dir)" <<'PYTHON'
import hashlib, json, sys
from pathlib import Path
code, policy, sha, repository = sys.argv[1:]
installed = json.loads(Path(policy).read_bytes())
pins = installed["publisherDigests"]
assert {"admission.py", "decision_logicielle.py", "catalog_edge.py", "catalog_stack.py",
        "stage.py", "catalog_functional.py"} <= pins.keys()
for name, expected in pins.items():
    path = Path(code, name)
    assert not path.is_symlink() and hashlib.sha256(path.read_bytes()).hexdigest() == expected, name
sys.path.insert(0, code)
import admission
assert Path(admission.__file__).resolve() == Path(code, "admission.py").resolve()
checker = admission.Admission(installed, Path(repository))
try:
    checker._ui_release(sha, checker._tree(sha), installed["catalogUiDelegation"], installed["catalogRelease"])
except admission.AdmissionError as error:
    assert str(error) == "protected private web change refused", error
else:
    raise AssertionError("la politique installée admet déjà ce SHA")
print("Refus confirmé par le publisher installé")
PYTHON
```

## 3. Retirer le trafic et appliquer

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
(cd "$B/before" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$B/before.sha256"
# Vérifier une dernière fois les originaux, puis installer la politique après ses fichiers.
(cd / && sha256sum --strict -c "$B/before.sha256") > /dev/null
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
(cd / && sha256sum --strict -c "$B/after.sha256") > /dev/null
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
cd -
flock -u 9
flock -u 8
```

## 4. Préparer, publier et recetter avant restitution du trafic

Comme pour le [runbook catalogue](PRIVATE_CATALOG_RELEASE.md), préparer depuis le compte opérateur, contrôler le reçu, puis répéter le rendu sur la release archivée.

```bash
runuser -u autoworld -- autofind-release prepare "$SHA"
autofind-release status
python3 -I - "$SHA" "$OLD" <<'PYTHON'
import json, sys
from pathlib import Path
r = json.loads(Path("/var/lib/aw-private-publish/status.json").read_bytes())
s = r["stage"]
assert (r["mode"], r["status"], r["requestedSha"], r["activeSha"]) == ("prepare", "PREPARED", *sys.argv[1:])
assert (s["mode"], s["status"], s["sha"], s["buildId"]) == ("stage", "CATALOG_ACCEPTED", sys.argv[1], r["buildId"])
assert s["dataset"] == "autoworld/leparking" and s["revocation"] == 401
assert all(s[k] is True for k in ("pass", "anonymousDenied", "parkingPreview", "sessionFavorite", "memberAnalyser",
                                  "temporaryAccountRemoved"))
print(r["id"], r["buildId"])
PYTHON
python3 -I -B "$TOOLS/rehearse-edge.py" "$CODE" "$B/member.conf" --prepared "$SHA"
```

Exiger le reçu **PREPARED** du SHA demandé, les sondes du catalogue et le succès de ce second essai : il compare cette fois `catalog-stage` (la même fonction `select`) à l’intégralité du modèle attendu. Un refus d’admission, une différence d’empreinte ou une demande concurrente interrompt la bascule, suivie du retour arrière de l’étape 5. Ne jamais réécrire un reçu.

```bash
runuser -u autoworld -- autofind-release publish "$SHA"
autofind-release status
python3 -I - "$SHA" <<'PYTHON'
import json, sys
from pathlib import Path
r = json.loads(Path("/var/lib/aw-private-publish/status.json").read_bytes())
m = json.loads(Path("/opt/aw-private-product/INSTALLATION.json").read_bytes())
h = r["transaction"]["health"]
assert r["status"] == "PUBLISHED" and r["requestedSha"] == m["sourceSha"] == h["sha"] == sys.argv[1]
assert r["buildId"] == m["buildId"] == h["buildId"] and h["mode"] == "live" and h["status"] == "CATALOG_ACCEPTED"
assert h["revocation"] == 401 and all(h[k] is True for k in ("pass", "anonymousDenied", "parkingPreview",
                                                             "sessionFavorite", "memberAnalyser", "temporaryAccountRemoved"))
print(r["id"], r["buildId"])
PYTHON
```

### Rôle staff et terminal privé

Après vérification du reçu, le propriétaire exécute la commande suivante dans un terminal root interactif privé. `manage staff` vérifie que son entrée standard est un terminal, y compris avec `--revoke`. Ne pas l’automatiser ni rediriger son entrée. Sans terminal, garder le formulaire fermé et reporter cette étape.

```bash
/opt/aw-private-web/manage staff Parisclement
```

```bash
# Éditer access.env sous root : AW_ACCESS_OPEN=1, contact et mentions validés.
systemctl restart aw-private-auth
systemctl start aw-private-edge@online
systemctl is-active aw-private-auth aw-private-edge@online
```

Exiger le reçu PUBLISHED et le bon build. Sur la connexion HTTPS locale avec le bon SNI (`curl --resolve autofind.tech:443:127.0.0.1 https://autofind.tech/acces/demande`), vérifier réception neutre, échec générique de connexion, session antérieure du propriétaire, refus de /admin/acces au membre, confirmation des décisions, catalogue, favoris et `/analyser`. Le redémarrage de l’autorité peut arrêter son frontal dépendant, d’où son démarrage explicite. Autoriser les courriers de recette vers des boîtes contrôlées seulement après accord du propriétaire. Activer les timers avec `systemctl enable --now aw-private-access-{mail,purge}.timer`, vérifier les échéances et une remise de chaque type. Un échec apparaît dans « Tous les comptes » et se reprogramme après correction du relais. Supprimer les seules identités de recette. Rétablir les règles réseau sauvegardées, puis vérifier par IPv4 et IPv6 le catalogue protégé et la demande.

## 5. Revenir au prédécesseur

Retirer à nouveau le trafic externe. Mettre `AW_ACCESS_OPEN=0`, désactiver les deux minuteurs avec `systemctl disable --now aw-private-access-{mail,purge}.timer`, arrêter les deux services oneshot et redémarrer auth puis edge. Relever les admissions, révocations et effacements survenus depuis la bascule. La révocation est définitive pour cette identité, les sessions sont supprimées. Pour le retour au terminal seul, la base migrée et le minuteur de purge peuvent rester en service.

Pour la restauration binaire, enlever le rôle nouvellement attribué si le compte ne le possédait pas déjà. L’ordre est imposé : produit d’abord, avec le **publisher modifié encore en place**, puis fichiers et politique. L’ancien `catalog_functional.py` ne reconnaît pas la gateway de cette PR.

### Activation antérieure sans pointeur

La fenêtre du 14 décembre 2026 précède la création du pointeur. Pour **cette fenêtre uniquement**, si le pointeur manque, suspendre les publications et enregistrer une seule fois la sauvegarde existante depuis un Bash root avant le rollback produit. Vérifier que `autofind-release status` indique la publication de `875b34b0` (build `yBuBmC6TdjFqH_AwCVrAU`). Le reçu de transaction référencé par ce statut doit identifier le même prédécesseur que `predecesseur.json`, soit `f356b8dc` (build `YVl4400Cpkq2k2FTW9M92`). Si le statut a changé, si un fichier existe déjà à l’emplacement du pointeur ou si un contrôle échoue, arrêter et faire vérifier la fenêtre par le pilote. Ne pas remplacer un pointeur.

```bash
set -euo pipefail
umask 077
B=/root/aw-publisher-backup-20261214T053248Z
test "$B" = "$(cat /root/aw-access-0220-20261213/B.txt)"
test -d "$B"
test ! -L "$B"
test "$(stat -c '%u:%a' "$B")" = 0:700
test ! -e /root/aw-access-0220-B.txt
test ! -L /root/aw-access-0220-B.txt
autofind-release status
python3 -I -B - "$B" <<'PYTHON'
import hashlib, json, sys
from pathlib import Path
backup = Path(sys.argv[1])
status = json.loads(Path("/var/lib/aw-private-publish/status.json").read_bytes())
old = ("f356b8dc56b262c3418ec4798bb3cc5175b68077", "YVl4400Cpkq2k2FTW9M92")
new = ("875b34b0e353a3a6c056d0d4358502674f2582de", "yBuBmC6TdjFqH_AwCVrAU")
assert status["status"] == "PUBLISHED" and (status["requestedSha"], status["buildId"]) == new
receipt = json.loads(Path(status["transaction"]["receipt"]).read_bytes())
previous = json.loads((backup / "predecesseur.json").read_bytes())
assert receipt["phase"] == "committed"
assert (receipt["new"]["sha"], receipt["new"]["buildId"]) == new
assert (receipt["old"]["sha"], receipt["old"]["buildId"]) == old == (previous["sourceSha"], previous["buildId"])
# Le manifeste du publisher nomme les chemins installés. Vérifier leurs copies privées.
files = {"/etc/aw-private-publish/policy.json": backup / "policy.json"}
for path in (backup / "publisher").iterdir():
    if path.suffix in (".py", ".cjs"):
        files["/usr/local/libexec/aw-private-publish/" + path.name] = path
expected = (backup / "publisher.sha256").read_text().splitlines()
actual = [f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {name}" for name, path in files.items()]
assert sorted(actual) == sorted(expected), "publisher.sha256"
PYTHON
(cd "$B/before" && sha256sum --strict -c "$B/before.sha256") > /dev/null
test -f "$B/identite.py"
test -s "$B/absent"
test ! -e "$B/B.txt"
test ! -L "$B/B.txt"
(set -C; printf '%s\n' "$B" > "$B/B.txt")
chmod 0600 "$B/B.txt"
ln -T "$B/B.txt" /root/aw-access-0220-B.txt
```

### Relire le pointeur et restaurer

Fermer le shell précédent pour libérer ses éventuels verrous. Dans un nouveau Bash root, relire la sauvegarde sans dépendre de l’environnement du premier terminal. Comparer le SHA et le build affichés à `autofind-release status`. Si le fichier manque ou désigne une autre fenêtre, interrompre la reprise et vérifier les originaux avec le pilote.

```bash
set -euo pipefail
POINTER=/root/aw-access-0220-B.txt
test -f "$POINTER"
test ! -L "$POINTER"
test "$(stat -c '%u:%a' "$POINTER")" = 0:600
B=$(cat "$POINTER")
[[ "$B" =~ ^/root/aw-publisher-backup-[0-9]{8}T[0-9]{6}Z(-[a-zA-Z0-9]{8})?$ ]]
test -d "$B"
test ! -L "$B"
test "$(stat -c '%u:%a' "$B")" = 0:700
test ! -L "$B/B.txt"
test "$POINTER" -ef "$B/B.txt"
cat "$B/predecesseur.json"
```

Si le nouveau produit a été publié, exécuter ce bloc **une seule fois**. En présence du journal d’une transaction interrompue, laisser la commande le récupérer, lire le résultat et vérifier le SHA avant toute autre action.

```bash
runuser -u autoworld -- autofind-release rollback
```

Si la préparation seule avait échoué et que le prédécesseur est toujours servi, sauter la commande de rollback produit. Pour une interruption avant l’installation des fichiers de l’étape 3, redémarrer les services arrêtés puis rendre le trafic et les verrous après contrôle de santé, sans restaurer les fichiers.

Après installation, vérifier le SHA et le build du prédécesseur sous les deux verrous repris dans ce même Bash, puis restaurer les fichiers, leurs modes et la politique. Le script contrôle les empreintes antérieures, l’absence des ajouts et la cohérence des pins du publisher.

```bash
set -euo pipefail
: "${B:?Relire le pointeur}"
test "$B" = "$(cat /root/aw-access-0220-B.txt)"
STATE=/var/lib/aw-private-publish
exec 8<"$STATE/operator.lock" 9<"$STATE/private/lock"
flock -n -x 8
flock -n -x 9
test ! -e "$STATE/private/transaction.json"
verifier_predecesseur() {
  python3 -I -B "$B/identite.py" > "$B/observe.json" && cmp "$B/predecesseur.json" "$B/observe.json"
}
verifier_predecesseur
systemctl stop aw-private-edge@online aw-private-auth
while IFS= read -r path; do rm -f -- "$path"; done < "$B/absent"
find /opt/aw-private-web/access_requests -depth -type d -empty -delete 2>/dev/null || true
rmdir /etc/systemd/system/aw-private-access-mail.service.d 2>/dev/null || true
while IFS= read -r -d '' original; do
  target=${original#"$B/before"}
  cp -a -- "$original" "$target.restore-0220"
  mv -T -- "$target.restore-0220" "$target"
done < <(find "$B/before" -type f -print0)
(cd / && sha256sum --strict -c "$B/before.sha256") > /dev/null
(cd / && sha256sum --strict -c "$B/publisher.sha256") > /dev/null
while IFS= read -r path; do test ! -e "$path"; done < "$B/absent"
python3 -I - <<'PYTHON'
import hashlib, json
from pathlib import Path
policy = json.loads(Path("/etc/aw-private-publish/policy.json").read_bytes())
digest = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
assert "accessRuntimeRevision" not in policy
for name, value in policy["publisherDigests"].items():
    assert digest("/usr/local/libexec/aw-private-publish/" + name) == value, name
for path in ("/opt/aw-private-web/settings.py", "/opt/aw-private-web/accounts.py", "/opt/aw-private-web/manage",
             "/opt/aw-private-web/nginx.conf", "/etc/systemd/system/aw-private-auth.service"):
    assert digest(path) == policy["installedFileDigests"][path], path
print("Publisher, politique et fichiers d’autorité restaurés")
PYTHON
systemctl daemon-reload
systemctl start aw-private-edge@online
systemctl is-active aw-private-auth aw-private-edge@online
verifier_predecesseur
flock -u 9
flock -u 8
```

Le frontal se recharge avec le renderer hôte inchangé et le modèle choisi par l’ancien `catalog_edge.py` pour le prédécesseur. Recontrôler le catalogue, les favoris, `/analyser`, le refus anonyme et l’absence du formulaire de demande. Vérifier la frontière du publisher en préparant le prédécesseur admis, puis restituer le trafic. Conserver la base migrée en place et planifier avec le pilote l’effacement des demandes résiduelles à leur échéance au moyen du runtime de maintenance qualifié ou par `manage remove`. Restaurer une base ancienne pourrait rétablir un accès révoqué. La sauvegarde hors ligne reste privée, avec une date d’expiration définie par le propriétaire.

## Recette isolée

Sur le poste de qualification, installer le lockfile puis construire Next avec le mode privé. Le test démarre nginx, Gunicorn et Next en loopback avec des sockets, une clé et une base temporaires. Le courrier est inspecté dans le backend mémoire Django. Le produit de test utilise le backend de fixtures offline déjà qualifié sur 3210.

```sh
pnpm install --frozen-lockfile
NEXT_PUBLIC_PRIVATE_WEB=1 pnpm exec turbo run build --filter=@auto-world/web
python3 infra/private-web/test/access.py
PRIVATE_WEB_NGINX=/opt/aw-private-web/bin/nginx PRIVATE_WEB_EVIDENCE="$PWD/test-results/TASK-0220" python3 infra/private-web/test/stack.py access
```
