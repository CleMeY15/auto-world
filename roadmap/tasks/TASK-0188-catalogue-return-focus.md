# TASK-0188 — Ouvrir les filtres au retour d’une fiche

Priorité P1 · Responsable web catalogue · En validation sur fixtures. La navigation entre fiches de [TASK-0161](TASK-0161-member-result-navigation.md) est intégrée sur `main@fabe6c24`. Le parcours suit le [contrat UX](../../docs/PRODUCT_UX.md).

## Parcours et critères

Un membre consulte une fiche depuis ses résultats filtrés, puis active « Retour aux annonces ». S’il commence à ouvrir « Filtres » dès que le HTML est affiché, son premier appui doit ouvrir le panneau et lui laisser le focus. Il peut alors changer la boîte de vitesses, consulter la liste vide et retirer ce seul critère pour retrouver son annonce.

Au retour, le navigateur restaure l’URL de recherche exacte, fragment d’origine compris. Si le membre n’a encore focalisé aucun contrôle, la carte consultée reçoit le focus, ou le contenu principal si la carte a disparu.

## Régression et vérification

Le [job catalogue de la PR 332](https://github.com/CleMeY15/auto-world/actions/runs/46205125640/job/141165926227) s’est arrêté en attendant le sélecteur « Boîte de vitesses » après un retour depuis la Citroën C3. Sur la base `a705f5e6`, le défaut a été reproduit en libérant les scripts entre la pression et le relâchement du pointeur. WebKit a focalisé « Filtres », puis le code a focalisé la carte et fait défiler la page de 356 px. Le relâchement a atteint la navigation et le panneau est resté fermé.

La restauration de l’URL s’applique dans les deux cas. Le code restaure le focus uniquement lorsque le document n’a encore aucun contrôle focalisé. Le [scénario navigateur](../../apps/web/test/private-catalog-browser.mjs) fait chevaucher un seul appui et l’hydratation dans la configuration WebKit mobile. Il vérifie le focus, l’URL, l’ouverture, la modification et le retrait du critère.

Les 11 inspections WebKit à 390 × 844 ont réussi sur fixtures. Le parcours de navigation Chromium a aussi réussi à 390 × 844 et 1280 × 900, avec retour au clavier et repli après retrait. Le LCP mesuré sur ce parcours est respectivement de 144 et 80 ms, et le CLS de 0,033 et 0. Le build privé avec TypeScript et le lint des fichiers modifiés passent. La CI conserve les captures et le reçu de la matrice complète.

Le changement concerne le focus du navigateur. La reprise opérationnelle consiste à rétablir la version précédente du composant et du test associé.

## Acceptation sur le prototype synthétique

Les quatre workflows du push sur `main@d5242e56` ont réussi au premier essai. Sur WebKit mobile à 390 × 844, une seule activation pendant l’hydratation ouvre « Filtres » et lui conserve le focus. Retirer « Manuelle » retrouve la Citroën C3 avec les autres critères appliqués. La matrice catalogue compte 45 inspections, la CI générale 726 parcours réussis et dix exclus, et le prototype persistant dix phases réussies. [Catalogue et captures](https://github.com/CleMeY15/auto-world/actions/runs/46210859499/artifacts/15289523807) · [CI](https://github.com/CleMeY15/auto-world/actions/runs/46210859427) · [Prototype persistant](https://github.com/CleMeY15/auto-world/actions/runs/46210859430/artifacts/15289589282)
