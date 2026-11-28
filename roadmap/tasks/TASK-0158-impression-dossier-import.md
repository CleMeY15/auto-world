# TASK-0158 — Imprimer mon dossier Allemagne → France

## Définition de prêt

Responsable de réalisation : Codex, voie web. La dépendance TASK-0134 est intégrée sur la base acceptée `7c7874e9`. Son dossier fournit les six préparatifs filtrés par vendeur, les coches locales et les trois ressources de Service Public. Le périmètre est la route existante `/importation` du prototype privé. Contrats : [TASK-0134](TASK-0134-dossier-import.md), [UX](../../docs/PRODUCT_UX.md), [design](../../DESIGN.md), [critères de livraison](../../docs/DEFINITION_OF_DONE.md) et ADR-0024/0028/0035.

## Parcours et critères d’acceptation

Après avoir préparé son dossier, l’acheteur ouvre l’impression native au clavier ou au toucher et choisit son imprimante ou la destination PDF proposée par son navigateur. La feuille reprend le trajet, le vendeur, les six libellés et détails applicables, leur état en toutes lettres, les trois destinations officielles lisibles sur papier et la portée personnelle du suivi. Elle exclut les commandes, la navigation et la session. L’impression depuis le menu du navigateur doit aussi fournir une liste générique à compléter à la main sans JavaScript. Fermer la boîte de dialogue laisse le dossier disponible.

## Plan de réalisation et de recette

1. Étendre le rendu existant à partir du même état et des mêmes ressources. Employer le bouton secondaire partagé et une mise en page papier propre au dossier.
2. Vérifier un parcours synthétique ciblé, avec appel à l’impression, vendeur et coches mixtes, papier/PDF, mode sans script et inspection mobile et bureau. Confier les suites générales à la CI existante.
3. Consigner les preuves et le retour arrière dans la [validation](../../docs/validation/TASK-0158.md). La coordination suit la revue et les gates de livraison.

## Qualification sur main

TASK-0158 est acceptée sur le prototype synthétique à `main@b476e783`. Les quatre workflows de ce push ont réussi dès la première tentative. L’impression du dossier préparé et de la liste vierge passe sur Chromium et WebKit, et les deux PDF A4 produits par Chromium figurent dans l’[artefact de la CI](https://github.com/CleMeY15/auto-world/actions/runs/46183561798/artifacts/15279456999). [Bilan de la PR 304](https://github.com/CleMeY15/auto-world/pull/304).
