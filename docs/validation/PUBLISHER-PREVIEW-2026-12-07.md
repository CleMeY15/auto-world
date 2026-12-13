# Qualification du compteur du catalogue membre · 7 décembre 2026

**Décision pour le pilote.** Le contrat catalogue passe sur fixtures. Le parcours membre demandé jusqu’à l’analyse d’annonce s’arrête à HTTP 403. La décision de publier le catalogue seul ou de qualifier une nouvelle route appartient au propriétaire. La [procédure d’intervention](../operations/PRIVATE_CATALOG_RELEASE.md#intervention-du-pilote-pour-le-candidat-du-7-décembre-2026) distingue la restauration du produit de celle du publisher.

GPT-6.2 Astra, Codex direct VPS, effort très élevé, sans sous-délégation. PR 400 partie de `2e8ee34e`. Source exportée de main : `94232f0eb4cf6dc79ca388ff46bc957324816459`, arbre `0a45d0024b09a2729634cfc59d3d205d686d67aa`. Ancien produit `89abcd6e22982c732c034938a573153d8a4b17d2`, build `H4HG5h_i88iqSTUEBZk6u`. Toutes les écritures de qualification portent sur des copies ou des fixtures. La revue indépendante de cette livraison reste au pilote.

## Frontière et entrées

- La PR 380 (`7061f721`) change la constitution de la taxonomie. La migration 007 combine les modèles du site et ceux observés dans la projection par une vue. Elle conserve les droits de lecture du rôle du catalogue. Aucun chemin HTTP ajouté.
- La PR 381 (`28ddbccf`, changement de passerelle dans `ba14f523`) étend uniquement la condition `lookup` de Django. Après vérification de la session et du mode catalogue, elle accepte le chemin exact `/catalogue/apercu` et garde le calcul de `X-Aw-Favorites-Scope` par HMAC de la clé de session. Le delta de `gateway.py` est d’une ligne. Aucun changement dans nginx, le login, les cookies, la clé ni le stockage Django. Le mode, le blob et le SHA-256 du nouveau frontal sont vérifiés ensemble par le [diff fonctionnel](../operations/publisher-functional.patch). Le profil favoris historique reste sélectionnable.
- nginx fait la sous-requête Django avec le cookie et l’URI d’origine. Il désactive la reprise des en-têtes client, reconstruit le scope à partir de la réponse Django, transmet au produit sur socket et impose `private, no-store, max-age=0`. La réponse à l’aperçu ne contient pas l’en-tête de scope. Deux sessions ont accès au même inventaire accordé. Les favoris restent cloisonnés.
- Next implémente GET et HEAD implicite. Il vérifie le mode, le scope et la fenêtre de filtres, force la source Le Parking, puis construit l’un des deux chemins fixes `/internal/leparking/count` et `/internal/leparking/models` sur le socket privé. Le lecteur accepte GET, contrôle la fenêtre de publication et le rôle de lecture. La réponse contient uniquement `{count,capped}` ou `{models}`. La PR adapte aussi la validation des libellés, les options, le SQL de comptage, les états d’erreur et les tests. La sonde produit `catalog_release.py` étend ses refus anonymes à l’aperçu et à sa facette.
- Observations à conserver pour ce SHA : un prix illisible, une marque répétée, un paramètre inconnu et une facette modèles sans marque retournent 400. Les deux chemins internes testés depuis nginx retournent 403, même connecté. HEAD retourne 200 sans corps, POST de même origine 405, PUT 403. La route retire toutes les clés `facet` lorsque la première vaut `models` avant son contrôle des doublons. Ainsi `facet=models&facet=count&brand=Renault` retourne 200 pour les modèles. Un `source=other` seul retourne 200 pour Le Parking. Ces deux requêtes restent confinées au lecteur prévu. Une exigence de rejet strict de ces entrées demande une correction du produit.

## Construction, répétition et retour arrière

Archive Git du SHA avec `tar.umask=0002`, Node 22.23.2, pnpm 10.15.0, lockfile gelé, import par copie. Hook catalogue `build-release.sh build` puis `verify` avec PostgreSQL système côté client, Node limité à 4096 Mio, Turbo en série. Build final forcé : 8 tâches exécutées, 0 cache, 42,6 s. Identifiant local `mEcOdmLUAUysP68ZUmSz7`. Le paquet source-build contient le web et son lecteur dans le même arbre. Manifeste de 25 645 entrées calculé avec la fonction du publisher, SHA-256 de la sérialisation JSON compacte triée `78544db2b5b871e293e2d137225942298e91e6d13225b58fc34850844a5e843b`. TAR local `acb9a400a296b4e140a97c320fe4c3300e5068c316dfda44f49d7881d1b53cfe`. Le contenu du TAR a été relu et comparé au manifeste, entrée par entrée. L’installation et le gel sous propriété root restent dans le vrai prepare.

- Application des deux diffs sous le verrou sur une copie de l’installation. Vérification des 23 digests des modules contre la politique résultante. Double application refusée, verrou occupé refusé, restauration d’un état intermédiaire puis nouvelle application réussies. Les six modules du diff fonctionnel résultant correspondent octet pour octet aux copies testées.
- `Admission.admit` avec miroir indépendant et preuves GitHub réelles, puis `classify` sur ses métadonnées, donnent `parking-preview` pour main et `session-favorites` pour l’ancienne publication. Le template favoris conserve son digest historique. Mode, blob ou SHA-256 altérés sont refusés. Dans le miroir de mutation, ajout d’un commentaire au vrai fichier et recalcul du commit, de l’arbre et des métadonnées par les méthodes de révision : blob `8665996f`, commit `4849af04`, refus `unrecognized catalogue functional contract`.
- Les sondes HTTP comparent recherche inclusive et exclusive, navigation, compteur et modèles avec le lecteur de référence. Sur chaque variante, l’appel anonyme retourne 401 avec corps vide. Le navigateur privilégié adapté à l’origine locale vérifie aussi le compteur avant soumission, le favori, la vignette et la fiche. Le validateur administratif des reçus, répété avec chemins de copies et contrôle de propriété root simulé, exige `parkingPreview: true` en stage et live pour le nouveau profil. L’ancien reçu passe sans ce champ.

## Recette sur boucle locale

nginx du VPS, Django et Gunicorn système, Next de production, lecteur Python, PostgreSQL 17 jetable en réseau désactivé sur socket (768 Mio, 1 CPU). Migrations Le Parking 001 à 004, 006 et 007, trois annonces synthétiques, deux marques et une taxonomie site complétée par les observations. Deux comptes locaux, base de sessions distincte. Ports loopback libres, certificat localhost éphémère accepté par le harnais. Les chemins de sockets sont substitués en espace privé. La sonde photo décode une image de fixture en mémoire. Les contrôles TLS publics, les identités systemd et les autorisations du déploiement restent à éprouver par le pilote.

| Parcours sur le build final | Chromium 390 | Chromium 1280 | WebKit 390 | WebKit 1280 |
|---|---|---|---|---|
| Connexion, liste de trois annonces, marque, modèles, prix et carrosserie | OK | OK | OK | OK |
| Cinq touches à 25 ms, un comptage, deux résultats avant application | OK | OK | OK | OK |
| Renault + Clio + Citadine, compteur à un, filtre appliqué, fiche | OK | OK | OK | OK |
| Analyse derrière le frontal, après connexion | 403 | 403 | 403 | 403 |
| Analyse d’un texte fictif sur le serveur de test Next autonome, scénario clavier et cinq blocs de résultat | OK | OK | OK | OK |

Un seul navigateur à la fois. Sur Chromium, une première requête maintenue en vol reçoit effectivement le signal d’annulation après modification du prix et seul le nouveau compte s’affiche. Le client temporise de 250 ms et borne la lecture Next à 1 500 ms. Changement de compte dans le même onglet et le même stockage : favori sélectionné chez A, absent chez B, ancienne clé nettoyée au retour chez A. Sur la même base de sessions, le harnais a ensuite remplacé Django, Next et le lecteur par ceux de `89abcd6e`. Les deux cookies préexistants ouvrent encore le catalogue et passent la sonde officielle de cette version. L’aperçu connecté retourne alors 403 et la liste anonyme 401. Le banc et les processus de recette ont été arrêtés.

## Coût du comptage SQL

Une base jetable, 20 Gio disponibles au contrôle mémoire avant mesure. Même projection que le banc `benchmark_leparking_count.py`, construite en table de fixture avec les index de `catalog_current` (`LIKE … INCLUDING INDEXES`). 800 000 lignes éligibles, identifiants décimaux sur huit caractères, titre de 160 caractères, prix `1000 + i % 60000`, une couleur rare. Après ANALYZE, 25 requêtes successives par cas avec le SQL émis par `parking_statement(..., counting=True)`. Durées client SQL, premier essai inclus, p95 au rang 24. Ces durées excluent TLS, acquisition de connexion et rendu.

| Filtre | Résultat SQL | Médiane | p95 | Maximum | Délais de 300 ms atteints |
|---|---:|---:|---:|---:|---:|
| Aucun | 10 001 | 3,27 ms | 4,58 ms | 14,13 ms | 0/25 |
| Couleur rare | 1 | 189,25 ms | 193,32 ms | 193,47 ms | 0/25 |
| Prix exact 60 999 € | 13 | 0,33 ms | 0,75 ms | 1,21 ms | 0/25 |

SQL lit au plus 10 001 correspondances ; le lecteur renvoie 10 000 et `capped=true` au-delà du plafond. Une recherche rare peut examiner les 800 000 lignes. Les tests `GrantTests.test_process_contention_and_release_on_exception`, `test_busy_count_skips_database` et `test_count_ceiling` passent. Un comptage concurrent qui trouve le verrou occupé rend 503 sans interroger PostgreSQL. L’annulation navigateur ne garantit pas l’interruption d’une requête SQL déjà en cours. Les distributions et latences du stock en production restent inconnues.
