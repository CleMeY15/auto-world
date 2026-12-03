# TASK-0216 · Référentiel complet marques/modèles Le Parking pour les filtres

En revue dans la PR 379. Développement GPT-6.2 Astra via Codex direct VPS. Dépendances TASK-0212 et TASK-0213.

Fournir au lecteur AutoFind.tech les marques et modèles présents dans l’index A–Z, même sans annonce courante. Le connecteur archive les pages et publie le référentiel en une transaction suivant le contrat SQL de la migration 006. Le raccordement des filtres appartient au consommateur.

La recette sur PostgreSQL jetable vérifie les clés du catalogue, les libellés, les collisions et la reprise. Une marque en échec sur vingt conserve ses lignes précédentes ou reçoit une ligne sans modèle. Deux échecs arrêtent immédiatement les requêtes et préservent la publication précédente.

[Exploitation et retrait](../../connectors/leparking/README.md#référentiel-des-marques-et-modèles)

Correctif de couverture, développé par GPT-6.2 Astra via Codex direct VPS.
Le rejeu du run 32066ce5 valide les compteurs des 517 marques (518 GET pour
un chargement complet). Les neuf grandes pages nécessitent la fermeture des
cartes à lien unique avant analyse du DOM. Les titres PUMA^ et RUF^ sont deux
alias explicites. La migration 007 expose les sources site et listing sur la
même paire de clés. Projection sur le catalogue lu le 3 décembre 2026 :
3 018 couples renseignés sur 3 018 et 280 708 annonces avec modèle sur
280 708 ; deux annonces sans modèle restent hors filtre. Validation locale sur
archives et PostgreSQL jetable. Livraison en revue.

Tour 1 de la PR 380, recette du 3 décembre par GPT-6.2 Astra (Codex direct VPS).
La branche listing lit les facettes éligibles matérialisées. Vérification avec
`af_rust_export_reader` en transaction de lecture seule : les 3 018 couples
renseignés des 280 708 annonces éligibles avec modèle sont couverts. Deux
autres annonces éligibles ont un modèle NULL. Sur PostgreSQL 17 jetable,
avec 250 marques et 5 000 couples, la lecture complète puis le filtre indexé
sur une marque prennent 44,941 / 0,236 ms à 300 000 annonces synthétiques et
40,491 / 0,224 ms à 800 000. Mesures du SELECT hors rafraîchissement horaire.
