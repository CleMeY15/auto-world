# TASK-0161 — Parcourir les fiches d’une page de résultats membre

P1, prototype synthétique. Réalisation web sur la base intégrée `54a88547`. Revue indépendante et décision de livraison au coordinateur. Le parcours reprend TASK-0126 pour une seule fenêtre du lecteur privé (ADR-0037, TASK-0152). Les accès par favori (ADR-0038) et par lien membre autonome (contrat de TASK-0154) conservent leur destination.

Depuis une carte, le membre peut suivre les fiches dans l’ordre affiché, voir sa position, revenir aux résultats et retrouver son focus. Les bornes et la page d’une seule annonce offrent uniquement les destinations existantes. Les liens fonctionnent en HTML. Après hydratation, le retour conserve aussi l’écriture originale des échappements et le fragment de l’adresse. Si la carte a disparu, le focus revient au contenu du catalogue.

Le paramètre web facultatif `parcours` contient les identifiants numériques de la page déjà lue, séparés par des virgules. La fiche vérifie leur unicité, la présence de l’identifiant courant et la limite de la fenêtre (100 au maximum). Ces références servent uniquement à construire des liens internes. Chaque ouverture, rechargement ou reprise relit la seule fiche demandée. Une 404 conserve le statut de retrait et les issues du parcours. Les favoris, le lien membre canonique et le lecteur ne reçoivent pas le paramètre. Aucune écriture de sélection dans le stockage du navigateur.

## Recette et reprise

Après le lint, les types et le build privé du paquet web, lancer `node apps/web/test/private-catalog-browser.mjs --result-navigation`. Le parcours Chromium sur fixtures locales couvre tri par prix, limite de deux, seconde page, deux bornes, erreur et reprise, retrait effectif, URL ancienne, lien direct et favori. Le double du lecteur vérifie les appels exacts durant les déplacements et le rechargement. Les inspections comprennent clavier, axe, débordement, LCP et CLS. La matrice générale exécute aussi le scénario dans WebKit en CI.

[Capture mobile](../../docs/validation/artifacts/TASK-0161/chromium-mobile-result-navigation.png) · [Capture bureau](../../docs/validation/artifacts/TASK-0161/chromium-desktop-result-navigation.png) · [Mesures locales](../../docs/validation/artifacts/TASK-0161/checks.json)

Les statuts et durées du frontal restent les indicateurs opérationnels. Aucune migration. Pour revenir en arrière, restaurer le build web antérieur. Une ancienne version ouvre une URL de fiche produite par ce changement après suppression de `parcours`.

## Correction de la récupération en HTML

La revue de `b7185180` a reproduit un retrait avec HTTP 404 et un corps vide sans JavaScript. La fiche conserve son adresse canonique et utilise désormais le Pages Router de Next pour produire dans la même réponse le statut du lecteur et le document HTML. Le reste du catalogue utilise l’App Router. Les deux rendus partagent le cadre du catalogue et la même portée des favoris. Sur adresse invalide, la réponse propose le catalogue et ne lit aucune annonce. Une fiche retirée conserve le retour et ses voisins si le contexte est valide. La réponse porte `private, no-store`. La passerelle continue de refuser la route de données interne du framework.

Le test ouvre la fiche précédente après retrait depuis un vrai navigateur sans JavaScript, vérifie le 404, l’adresse inchangée, le corps lisible et utilise les deux issues. Il vérifie aussi la récupération de `limit=02`, le fragment reçu après l’hydratation par « Aller au contenu » et le retour du focus. [Capture du retrait sans scripts](../../docs/validation/artifacts/TASK-0161/withdrawn-html.png). Les deux configurations Chromium, le build avec types, le lint, le contrôle des traces serveur, la vérification du paquet et deux tests ciblés de passerelle passent sur fixtures.

La contre-revue de la fiche rendue sur le serveur a confirmé la 404 lisible sans JavaScript, le refus des critères invalides avant lecture, le cache privé et le menu membre dans l’assemblage avec le partage et les recherches enregistrées. Dans le contrôle de pagination, le retour depuis une fiche passe par un fragment temporaire pour rendre le focus à la carte. Le test attend que le navigateur retrouve l’URL exacte de la troisième page. La matrice locale corrigée a produit 44 inspections et 44 captures sur Chromium et WebKit, mobile et bureau.

## Intégration avec le partage de fiche

Sur la base du partage membre `cc08d834`, le test de copie a reproduit un retour vers une recherche invalide lorsque des paramètres et un fragment étaient ajoutés à l’adresse de la fiche après son ouverture. La carte prend en compte le fragment de la liste au moment du départ. Une fois sur la fiche, le lien de retour conserve la recherche d’origine. Le test vérifie la copie du lien canonique, la restitution de l’URL exacte et le focus sur la carte Renault Clio. Les parcours de partage passent dans Chromium et WebKit aux deux tailles, et les deux parcours ciblés de navigation passent dans Chromium, y compris le retrait sans JavaScript. Build privé et lint ciblé réussis.

## Intégration des recherches enregistrées

Sur `main@0b5c81ca`, la liste et la fiche utilisent le cadre commun qui transmet la portée de session au menu « Mes recherches ». Un contrôle sur la fiche ouvre ce menu, attend que la lecture de session affiche la liste vide, puis le referme avant de poursuivre vers la fiche suivante. Le build privé avec TypeScript et les deux parcours Chromium ciblés (mobile et bureau) passent sur fixtures, y compris le retrait avec retour en HTML sans JavaScript. La qualification distante reste à effectuer.

Sur la base de la comparaison des favoris `048e9109`, le build privé et les deux modes ciblés du harnais passent sur Chromium mobile et bureau. Le mode navigation conserve le menu membre, le retour exact depuis la fiche et les issues de retrait en HTML. Le mode comparaison conserve les contrôles de session et la distinction entre favoris homonymes. Les quatre inspections mesurent un LCP de 56 à 76 ms et un CLS maximal de 0,033 sur ces fixtures.

La navigation entre fiches de TASK-0161 est acceptée sur le prototype synthétique à `main@fabe6c24`, arbre `7b59cb92`. Les cinq workflows du push ont réussi à la première tentative. La CI compte 710 parcours réussis et dix exclusions. Le catalogue privé a validé 45 inspections, dont la navigation sur Chromium et WebKit aux deux formats et le retour après retrait sans JavaScript sur Chromium mobile. Le prototype persistant a réussi ses dix phases. [CI](https://github.com/CleMeY15/auto-world/actions/runs/46191732576) · [Catalogue privé](https://github.com/CleMeY15/auto-world/actions/runs/46191732594) · [PR 307](https://github.com/CleMeY15/auto-world/pull/307).
