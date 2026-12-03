# Essayer le prototype AutoFindex

Vous cherchez deux publications fictives du même modèle. Pouvez-vous retrouver la moins chère, vérifier quand son prix a été observé, puis reprendre votre comparaison après avoir fermé la page ?

## Ouvrir la démonstration

Cette recette correspond à la révision `d7bec8ec` du prototype. Si vous utilisez le site hébergé, demandez à la personne qui organise l’essai de vous confirmer l’adresse de test et la version installée.

Sur la machine où le prototype tourne, ouvrez la [démo locale](http://127.0.0.1:3111/demo). L’en-tête doit afficher **Prototype local persistant**. Les annonces et leurs observations sont fabriquées pour cet essai.

Si vous préparez vous-même la démo, utilisez le checkout du projet et les prérequis du [guide de démarrage](PROTOTYPE_WEB.md#start-and-seed-a-distinct-project). Pour un projet neuf, lancez `pnpm prototype:web:start --seed`. Gardez le nom exact du projet affiché au démarrage. Ouvrez la page après le message `prototype_application_ready`. Un profil de navigateur dédié permet d’essayer les listes sans toucher aux favoris que vous avez déjà dans un autre profil.

## Trouver deux publications

1. Dans **Recherche**, laissez « Recherche par mots » vide. Saisissez **40000** en budget maximum (€). Activez **Afficher les critères avancés**, saisissez **200000** en kilométrage maximum (km) et **2016** en année de première immatriculation fictive. Choisissez **Marque A fictive**, puis **Modèle A1 fictif**. Choisissez **Prix croissant (EUR d’abord)**, puis **Rechercher**.
2. Sur un projet neuf préparé avec ces données, la première carte affiche **8 025 € et 10 125 km**, la deuxième **8 525 € et 12 625 km**. Ces deux cartes suffisent pour la suite. Si la page signale que l’instant de démonstration est ancien, les cartes restent consultables et le total exact peut être absent.
3. Sur la première carte, choisissez **Ajouter aux favoris**. Dans les résultats, choisissez **Enregistrer cette recherche**, nommez-la « A1 de 2016 », puis **Enregistrer**.
4. Ouvrez **Voir le détail** sur la première carte. Dans **Historique des observations**, lisez la date associée à **Prix observé**. Revenez avec **Retour aux résultats**.

## Comparer et retrouver vos choix

1. Sur chacune des deux premières cartes, activez **Comparer**. Avec un lecteur d’écran, chaque bouton annonce aussi le numéro de sa publication. Activez ensuite le bouton **Comparer** de la sélection pour ouvrir le tableau.
2. Repérez la ligne **Prix observé**. Sur le projet neuf, l’écart entre les deux prix est de **500 €**. Sur téléphone, faites défiler le tableau horizontalement pour lire l’autre colonne. Choisissez **Enregistrer cette comparaison**, nommez-la « Mes deux A1 », puis **Enregistrer**.
3. Ouvrez **Enregistrés**. Fermez la page, puis rouvrez la démo **dans le même profil de navigateur, à la même adresse**. Dans **Enregistrés**, retrouvez le favori, « A1 de 2016 » et « Mes deux A1 ».
4. Pour la recherche, **Charger les critères** remplit le formulaire. **Rechercher** relit le catalogue. Revenez dans **Enregistrés**. Pour la comparaison, **Ouvrir** présente les deux références. **Charger la comparaison** relit leurs valeurs actuelles.

Ces deux captures proviennent du test du parcours persistant. Il y utilise le tri par kilométrage décroissant et renomme ses listes. Les valeurs et noms visibles correspondent à cet essai. [Comparaison sur téléphone](validation/TASK-0199/prototype-web-chromium-phone-comparison.png) · [Mes listes sur bureau](validation/TASK-0199/prototype-web-webkit-desktop-saved-focus.png)

## En cas de difficulté

- **Aucun résultat.** Revenez aux critères, vérifiez le modèle, l’année, les deux plafonds et le champ de mots vide. Si le projet a démarré sans données, demandez à la personne qui le gère de vérifier le projet et son chargement.
- **Recherche indisponible.** Notez le message et l’étape. L’opérateur peut vérifier les services puis reprendre le projet conservé avec son nom exact. [Reprise du projet](PROTOTYPE_WEB.md#restart-the-persistent-project)
- **Liste manquante après réouverture.** Vérifiez le profil du navigateur et l’adresse. Le catalogue est conservé dans le projet. Les favoris, recherches et comparaisons sont conservés par le navigateur. Si un avertissement de stockage limite les changements à la session, notez-le avant de fermer la page.

## Donner votre avis

Répondez dans le fil de suivi avec le navigateur, le format d’écran et le résultat pour la recherche, la vérification du prix sur la fiche, la comparaison et la réouverture des listes. Pour une difficulté, indiquez le bouton utilisé, ce que vous attendiez et ce que vous avez vu.

**Ce parcours vous paraît-il utilisable pour rechercher et comparer deux publications ?** Indiquez « oui », « oui avec réserves » ou « non », avec la raison principale. Cet avis humain alimente la décision sur le jalon V1 du prototype synthétique. [Critère du jalon](decisions/ADR-0028-v1-prototype-functional-gate.md#v1-milestone-and-return-to-security)
