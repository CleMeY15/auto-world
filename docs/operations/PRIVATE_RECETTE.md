# Mettre à disposition la recette synthétique sur AutoFindex

Le propriétaire a autorisé un accès nominatif au parcours recherche → fiche → comparaison → listes depuis son appareil. Adresse à communiquer **après** la vérification externe : `https://autofind.tech/recette/demo`. Le catalogue membre conserve son installation et son adresse. [Décision](../decisions/ADR-0039-recette-privee-synthetique.md) · [Preuves et état de mise en service](../validation/TASK-0200.md).

## Préparer le candidat comme administrateur du publisher

1. Identifier la révision de `main` revue, ses contrôles du push, le manifeste du catalogue actuellement servi et les versions de la passerelle et du frontal effectivement installés. La procédure `autofind-release publish` installée vise la racine du catalogue. Le publisher et les sessions T3 résident sur ce VPS. Pour ajouter la seconde destination, la session qui installe les unités systemd et la configuration nginx doit disposer des droits système correspondants.
2. Dans une copie de build dédiée, sous une identité non privilégiée, utiliser le Node et le pnpm du dépôt, installer avec `pnpm install --frozen-lockfile`, puis lancer `sh infra/private-web/recette/build-release.sh build`. Geler l’arbre avec son `node_modules`, les bibliothèques du workspace, le build Next et son lanceur. Rejouer `sh infra/private-web/recette/build-release.sh verify` sur la copie destinée à `/opt/aw-private-recette`. Consigner SHA Git, arbre, empreinte du manifeste et `apps/web/.next/BUILD_ID`.
3. Provisionner un projet de recette autonome avec le profil synthétique de TASK-0119 et son stockage dédié. L’instance doit démontrer le chargement, le nombre de publications et la recherche des deux A1 du guide. Le backend écoute sur `127.0.0.1:3211` **dans** `/run/netns/aw-private-recette`, distinct du loopback de l’hôte. L’administrateur fournit ce namespace et la transaction de démarrage du backend. Aucune redirection vers les ports des autres projets. La procédure locale `pnpm prototype:web:start` lance aussi le serveur Next du projet et ne constitue pas la transaction de mise en ligne. [Profil et reprise](../PROTOTYPE_WEB.md).
4. Installer depuis l’arbre gelé le [service web de recette](../../infra/private-web/recette/aw-private-recette.service). Préparer le compte système et le groupe `aw-private-recette` sans accès aux lecteurs et aux secrets du catalogue. Le socket `/run/aw-private-recette/web.sock` appartient à ce service. Donner à l’identité du frontal le groupe supplémentaire `aw-private-recette`. Conserver les identités, la base des comptes et les clés TLS sous les propriétaires existants.
5. Intégrer les règles approuvées de cette révision dans la configuration **effectivement gérée** par le publisher. Préserver les routes installées du catalogue, y compris celles qui diffèrent du modèle du dépôt. Préparer les options `AUTOFIND_PRIVATE_CATALOG=1` et `AUTOFIND_PRIVATE_RECETTE=1` sur l’autorité Django et le renderer de l’edge candidat. Garder la configuration précédente prête à restaurer et tester d’abord en HTTPS sur le frontal loopback comme dans le [runbook privé](PRIVATE_WEB.md).

## Vérifier avant d’annoncer l’adresse

Pour répéter la lecture avec le paquet web dans un projet de développement isolé, [démarrer séparément l’API du profil web](../PROTOTYPE_WEB.md#répéter-la-recette-avec-un-frontal-séparé). Le paquet et le lanceur ont chacun leur cycle de vie. L’installation sur le VPS utilise le backend et l’espace réseau dédiés décrits ci-dessus.

Sous l’identité autorisée à joindre le socket de recette, exécuter `sh infra/private-web/recette/check-candidate.sh`. Le contrôle lit la page et la recherche par le même socket que nginx. Il vérifie la présence du lien de déconnexion, le préfixe des assets, la version des fixtures et les deux premières cartes. Les vérifications du frontal et de la connexion ci-dessous portent sur la chaîne complète.

| Vérification | Résultat attendu |
| --- | --- |
| Nouveau profil anonyme | La page canonique propose la connexion. Les recherches, les fiches JSON et un chunk du candidat ne livrent aucun contenu du produit. |
| Connexion existante | Après connexion, retour à `/recette/demo`. Le lien de déconnexion passe par `/acces/deconnexion`. Les assets et appels synthétiques passent sous `/recette/`. |
| Recherche sur le profil prévu | 8 025 € et 10 125 km, puis 8 525 € et 12 625 km. Vérifier la date du prix sur la fiche, l’écart de 500 € dans la comparaison et les trois listes après réouverture du même profil. [Critères et gestes](../RECETTE_PROTOTYPE_V1.md). |
| Clavier, mobile et bureau | Ouvrir la fiche au clavier, revenir aux résultats et ouvrir la comparaison. Vérifier la lecture des deux colonnes sur mobile, le focus au retour et l’accès à Enregistrés. |
| Session fermée | Recharger la page, l’asset et l’API dans le profil déconnecté. La session précédente n’accorde plus la lecture. Les informations de liste du navigateur suivent le nettoyage de l’origine à la déconnexion. |
| Continuité | Vérifier dans une session membre l’accès au catalogue à son adresse actuelle. Comparer le SHA et le BUILD_ID du produit actif avant et après. Les compteurs de statut et de durée suffisent au suivi. |

L’administrateur répète ces vérifications derrière le frontal candidat, puis depuis un appareil externe sur la route HTTPS installée. Consigner les révisions servies, la date, les statuts anonymes et le résultat des deux parcours dans la validation. Garder identifiants, cookies, critères de recherche des membres et contenus réels hors des preuves.

## Retour arrière

Fermer d’abord le second routage sur le frontal et l’autorité. Vérifier sur le domaine que la recette est fermée et que le catalogue répond encore. Arrêter le service et le backend propres à la recette. Conserver les volumes de ce projet pour une reprise contrôlée. Une restauration du catalogue par la commande générale changerait la destination active.
