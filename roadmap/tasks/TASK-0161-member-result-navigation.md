# TASK-0161 — Parcourir les fiches d’une page de résultats membre

P1, prototype synthétique. Réalisation web sur la base intégrée `54a88547`. Revue indépendante et décision de livraison au coordinateur. Le parcours reprend TASK-0126 pour une seule fenêtre du lecteur privé (ADR-0037, TASK-0152). Les accès par favori (ADR-0038) et par lien membre autonome (contrat de TASK-0154) conservent leur destination.

Depuis une carte, le membre peut suivre les fiches dans l’ordre affiché, voir sa position, revenir aux résultats et retrouver son focus. Les bornes et la page d’une seule annonce offrent uniquement les destinations existantes. Les liens fonctionnent en HTML. Après hydratation, le retour conserve aussi l’écriture originale des échappements et le fragment de l’adresse. Si la carte a disparu, le focus revient au contenu du catalogue.

Le paramètre web facultatif `parcours` contient les identifiants numériques de la page déjà lue, séparés par des virgules. La fiche vérifie leur unicité, la présence de l’identifiant courant et la limite de la fenêtre (100 au maximum). Ces références servent uniquement à construire des liens internes. Chaque ouverture, rechargement ou reprise relit la seule fiche demandée. Une 404 conserve le statut de retrait et les issues du parcours. Les favoris, le lien membre canonique et le lecteur ne reçoivent pas le paramètre. Aucune écriture de sélection dans le stockage du navigateur.

## Recette et reprise

Après le lint, les types et le build privé du paquet web, lancer `node apps/web/test/private-catalog-browser.mjs --result-navigation`. Le parcours Chromium sur fixtures locales couvre tri par prix, limite de deux, seconde page, deux bornes, erreur et reprise, retrait effectif, URL ancienne, lien direct et favori. Le double du lecteur vérifie les appels exacts durant les déplacements et le rechargement. Les inspections comprennent clavier, axe, débordement, LCP et CLS. La matrice générale exécute aussi le scénario dans WebKit en CI.

[Capture mobile](../../docs/validation/artifacts/TASK-0161/chromium-mobile-result-navigation.png) · [Capture bureau](../../docs/validation/artifacts/TASK-0161/chromium-desktop-result-navigation.png) · [Mesures locales](../../docs/validation/artifacts/TASK-0161/checks.json)

Les statuts et durées du frontal restent les indicateurs opérationnels. Aucune migration. Pour revenir en arrière, restaurer le build web antérieur. Une ancienne version ouvre une URL de fiche produite par ce changement après suppression de `parcours`.
