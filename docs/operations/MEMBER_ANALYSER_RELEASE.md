# Publication de l’analyseur membre

Le pilote intervient après revue indépendante, fusion par le propriétaire et réussite des contrôles du SHA intégré. Le frontal nginx existant vérifie la session pour chaque document et chunk via Django. La nouvelle gateway admet le document exact dans le catalogue privé. La CSP de Next accompagne la réponse et nginx ajoute le cache privé no-store.

Le point de départ administratif est l’[intervention du pilote du 7 décembre, PR 400](https://github.com/CleMeY15/auto-world/blob/08a8556e42566870a813df9bc61de8283422fb8d/docs/operations/PRIVATE_CATALOG_RELEASE.md).

1. Relever le SHA et le build actifs dans le statut et le manifeste sous /opt/aw-private-product. Le prédécesseur répété est `94232f0eb4cf6dc79ca388ff46bc957324816459`, build `sFLAI4IDM7xR8A8q4_50v`.
2. Depuis un répertoire revu appartenant à root, parents compris, réunir les deux fichiers ci-dessous. Le script exige les empreintes des six entrées installées par la requalification de la PR 400, prend le verrou du publisher et affiche le chemin du backup. Conserver ce chemin.

   ```sh
   set -eu
   sha256sum --strict -c - <<'SUMS'
   0017d2d5ce5d1e3bf57712e04a6bbe03763ca5bdf751e5cbac31ba60422ee9cd  apply-analyser.sh
   47c44ca0ae4cf345e519834a1d3cdc457e6920acd336ea9ae6a07a8c0ba2c904  publisher-analyser.patch
   SUMS
   sudo /bin/bash ./apply-analyser.sh apply
   ```

3. Comme opérateur, lancer `autofind-release prepare "$sha"` pour le SHA intégré accepté. Vérifier `autofind-release status` et le reçu PREPARED, stage CATALOG_ACCEPTED, SHA et build ID concordants, jeu autoworld/leparking, parkingPreview, sessionFavorite, memberAnalyser, anonymousDenied et temporaryAccountRemoved vrais, revocation 401. Appliquer les contrôles du [runbook catalogue](PRIVATE_CATALOG_RELEASE.md).
4. Sur accord de bascule, `autofind-release publish "$sha"`. Vérifier le reçu PUBLISHED, les mêmes preuves en live et le SHA/build du manifeste actif. En navigation privée, ouvrir /analyser (401), se connecter depuis l’accueil, suivre « Analyser une annonce », analyser un exemple fictif puis l’ajouter à la comparaison. Après déconnexion, vérifier de nouveau le 401.
5. Pour retirer le produit, vérifier le statut et la version réellement active, puis si nécessaire lancer `autofind-release rollback` avec le nouveau publisher en place. Vérifier le SHA/build du prédécesseur, la santé du catalogue, le 403 connecté sur /analyser et le refus anonyme. Pour retirer ensuite la requalification, depuis le répertoire administrateur, lancer `sudo /bin/bash ./apply-analyser.sh rollback "$backup"` avec le chemin imprimé à l’étape 2. Le script contrôle les empreintes avant et après restauration.

Pour répéter le diff hors service, reproduire l’arborescence des six cibles, le fichier de verrou et le répertoire root dans une copie privée sous ~/.cache/publisher-analyser/. Comme utilisateur ordinaire, préfixer les arguments apply ou rollback du script par `--copy "$copie"`.
