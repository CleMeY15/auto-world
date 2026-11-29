# TASK-0168 — Relire un favori synthétique indisponible

Revue indépendante effectuée. Le plafond de quatre lectures simultanées a été corrigé et vérifié sur fixtures. Huit jobs réussis sur la source. Acceptée sur le prototype synthétique à `main@29222299` après quatre workflows réussis. [CI du push](https://github.com/CleMeY15/auto-world/actions/runs/46206270611). Responsable implémentation : Codex, gpt-6.2-astra, effort ultra. Branche `t3/retry-favorite-read`, base `origin/main@e39b45db`.

Dans `/demo#saved`, une personne dont un favori n’a pas pu être lu doit pouvoir réessayer sur sa carte et poursuivre la consultation des autres. La page Favoris du catalogue membre relève d’un parcours distinct.

- Dépendance livrée et parcours local : [TASK-0103](TASK-0103-synthetic-web-flow.md). Contrats : [client V2](../../apps/web/src/demo/client.ts), [protocole](../../apps/web/src/demo/protocol.ts), [stockage local](../../apps/web/src/demo/favorites.ts), [UX](../../docs/PRODUCT_UX.md).
- Réutiliser la lecture individuelle et les composants existants. Afficher le réessai pour une erreur temporaire avec la démo active et le navigateur en ligne. Conserver le retrait et les identifiants.
- Dédupliquer les activations simultanées sur une carte. Partager le plafond de quatre lectures entre chargement initial et réessais. Préserver les cartes voisines. Écarter une réponse devenue obsolète après retrait, navigation ou passage hors connexion.
- Vérifier sur le build, avec deux identifiants synthétiques, le 503 puis la récupération ciblée, les appels par identifiant, le clavier et la présentation mobile/bureau. Confier les suites générales et l’acceptation au coordinateur et à la CI.

[Notes de validation et retour arrière](../../docs/validation/TASK-0168.md)
