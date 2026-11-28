# TASK-0181 — Conserver la destination choisie pendant une recherche

P1 · Démo synthétique · En revue · Responsable web, Codex GPT-6.2 Astra (ultra). Branche `fix/task-0181-demo-search-navigation`, base `179c386a`.

## Parcours et acceptation

Depuis `/demo`, l’acheteur soumet une recherche puis ouvre Enregistrés. Une réponse tardive, même vide, doit le laisser dans Mes listes, avec le focus et l’historique de cette destination. S’il revient au formulaire avant une erreur tardive, il doit pouvoir immédiatement relancer une recherche. Seule cette nouvelle soumission peut afficher ses résultats.

Le parcours web de [TASK-0103](TASK-0103-synthetic-web-flow.md) et les recherches enregistrées de [TASK-0108](TASK-0108-local-saved-searches.md) sont intégrés. Les contrats de [recherche V2/V3](../../docs/decisions/ADR-0033-keyword-search.md), de [liens partagés](../../docs/decisions/ADR-0021-synthetic-search-links.md) et de [navigation accessible](../../docs/PRODUCT_UX.md) s’appliquent.

## Réalisation et preuve attendue

1. Retenir une réponse HTTP synthétique au point d’entrée normal. Vérifier le défaut à 390 × 844 sur Chromium et WebKit.
2. Rattacher la requête au fragment de départ. À la navigation, annuler la lecture et libérer son état de chargement. Vérifier à la réception que la requête et le fragment sont encore courants avant tout résultat, erreur, focus ou navigation.
3. Tester le retour rapide par l’historique, la soumission suivante au clavier, le tri, la pagination et la restauration. Inspecter Mes listes aux largeurs 320, 390, 768 et 1440 px.

Le changement porte sur le cycle de la requête dans le navigateur. Le suivi existant des résultats intervient après leur acceptation. Aucune migration de stockage ou de contrat HTTP. Un revert du commit rétablit le comportement précédent. La PR consigne les résultats et les limites pour la revue du coordinateur.

## Validation locale

La réponse vide HTTP 200 a reproduit le saut vers `#results` à 390 × 844 sur la base, avec Chromium V2/V3 et WebKit V2. Après correction, 20 parcours ciblés et deux inspections visuelles passent sur Chromium et WebKit. Le test retient la réponse même après l’annulation pour exercer le traitement d’un retour tardif. Il couvre aussi un HTTP 503 livré après Précédent puis Suivant, et contrôle que le bouton est déjà disponible avant cette livraison. [Test de régression](../../apps/web/test/ui/demo-search-navigation.spec.ts).

Aux quatre formats, Enregistrés reste actif, le titre Mes listes garde son contour de focus et Tab atteint Retour à la recherche. Aucun débordement horizontal mesuré. Les captures proviennent de navigateurs Linux, avec l’apparence sombre de la démo. [Huit captures de Mes listes](../../docs/validation/artifacts/TASK-0181/mes-listes.webp).
