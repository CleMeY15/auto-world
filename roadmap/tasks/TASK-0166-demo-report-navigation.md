# TASK-0166 — Parcourir les rapports joints à une annonce

Revue indépendante effectuée et correction vérifiée sur fixtures. Intégrée sur `main@a2f73b3e`. Les quatre parcours de rapports ont réussi sur ce push et sur `main@a705f5e6`, où la matrice du catalogue a aussi réussi après la correction de mesure. [Qualification](https://github.com/CleMeY15/auto-world/actions/runs/46204507095). Responsable web. Dépendance acceptée [TASK-0129](TASK-0129-histovec-message.md), contrat [ADR-0034](../../docs/decisions/ADR-0034-synthetic-listing-reports.md).

Depuis la fiche B2, lire HistoVec, passer à carVertical dans le même lecteur, puis retrouver la fiche et sa recherche. Chaque ouverture passe par le lecteur serveur et son contrôle du corpus actif. Les liens proviennent de `reportsForListing`. B1 conserve son unique exemple CARFAX. Le retour arrière technique consiste à révoquer ce commit, sans migration.

## Preuve locale

- Recherche à 18 000 € triée par prix décroissant. Après la deuxième pièce et le retour, le test compare les critères, le tri et le contenu de toutes les cartes dans l’ordre initial. Le focus revient sur B2. Le saut au contenu, Tab puis Entrée ouvrent la deuxième pièce au clavier. L’onglet lecteur garde `opener === null`.
- Quatre cas Playwright réussis sur Chromium et WebKit en 10,4 s, dont le refus du mauvais véhicule et du mode désactivé. Test unitaire de rattachement, lint, types et build web réussis. Vérification complémentaire sur Chromium du Ctrl-clic et du parcours par liens HTML avec JavaScript désactivé.
- Après revue, le lecteur retire le marqueur d’ouverture de l’adresse et conserve le retour dans l’entrée d’historique de l’onglet. Sur Chromium et WebKit, la copie de la deuxième adresse dans un nouvel onglet permet d’y retrouver la fiche B2. Dans le lecteur initial, même après actualisation, le retour ferme cet onglet et restitue la recherche d’origine. Les quatre cas ciblés passent en 12,3 s sur le build corrigé.
- Rejeu isolé du contrôle de version du serveur, à identité B2 constante. HistoVec en v2 répond 200, carVertical en v3 répond 404, puis carVertical en v2 répond 200.
- Inspection à 390 × 844 et 1440 × 900. La mention fictive, la provenance et le lien vers l’autre fournisseur sont visibles. Hauteur du lien 44 px. [HistoVec sur mobile](../../docs/validation/TASK-0166/b2-histovec-mobile.png) · [carVertical sur bureau](../../docs/validation/TASK-0166/b2-carvertical-bureau.png).

La navigation entre rapports de TASK-0166 est intégrée à `main@a2f73b3e`. La fusion et sa source `953303ee` ont le même arbre `5969b1eb`. Les huit jobs de la source ont réussi. Les scénarios HistoVec et carVertical ont validé le rattachement du rapport au véhicule et le retour sur B2 dans Chromium et WebKit. Les quatre workflows du push sur main sont en cours de qualification. [CI du push](https://github.com/CleMeY15/auto-world/actions/runs/46202964936) · [PR 312](https://github.com/CleMeY15/auto-world/pull/312).
