# TASK-0191 — Conserver les favoris entre deux écritures successives

Responsable : implémentation web. Base vérifiée : `origin/main@29222299`. Dépendances livrées : [TASK-0103](TASK-0103-synthetic-web-flow.md) pour le parcours Favoris et [TASK-0119](TASK-0119-persistent-web-prototype.md) pour les namespaces. Contrats : [ADR-0016](../../docs/decisions/ADR-0016-synthetic-web-flow.md) et [ADR-0032](../../docs/decisions/ADR-0032-persistent-web-prototype.md).

Dans la démo synthétique, deux onglets ouvrent les mêmes favoris vides. A termine l’ajout de `lst_first`, puis B ajoute `lst_second` avant sa notification. Les deux appels doivent rendre immédiatement `true`. Une nouvelle lecture et les deux onglets après notification doivent retrouver les identifiants dans cet ordre.

- Relire la clé du namespace avant une mutation persistée et à la réception d’un événement pertinent. Vérifier les octets changés selon le format V1 existant.
- Tester les deux instances en offline et prototype, le retrait puis l’annulation à la position d’origine malgré un ajout intermédiaire, les doublons et la capacité. Conserver la protection des octets corrompus ou futurs et le repli en mémoire après refus ou quota.
- La garantie suppose que l’écriture de A est visible à la lecture de B. Si deux onglets lisent la même valeur avant que l’un écrive, la dernière écriture peut encore remplacer l’autre. Le couple lecture/écriture de Web Storage ne fournit pas de transaction.

Retour arrière : révoquer le commit de la tâche. Les deux clés et leur format V1 restent lisibles par la version précédente. Le comportement antérieur de perte d’ajout peut alors réapparaître. Le coordinateur porte le manifeste ROADMAP/CURRENT et l’acceptation d’intégration.

## Qualification sur le prototype synthétique

Les quatre workflows du push sur `main@69a731e5` ont réussi dès la première tentative. Les tests du store en modes offline et prototype vérifient l’ordre de deux ajouts successifs et le maintien de cet ordre après livraison d’une notification retardée, retrait et annulation. La garantie suppose que le second onglet peut déjà lire l’écriture du premier. [Tests du store](https://github.com/CleMeY15/auto-world/actions/runs/46219741021/job/141211565014)

Chromium et WebKit totalisent 740 tests UI réussis et 10 exclusions. Le catalogue privé a validé 45 inspections, le prototype persistant a passé ses dix phases et l’outillage a réussi sur Ubuntu et Windows. [CI](https://github.com/CleMeY15/auto-world/actions/runs/46219741021) · [Reçu du catalogue](https://github.com/CleMeY15/auto-world/actions/runs/46219741144/artifacts/15293189019) · [Reçu du prototype](https://github.com/CleMeY15/auto-world/actions/runs/46219741004/artifacts/15293601252) · [Outillage](https://github.com/CleMeY15/auto-world/actions/runs/46219740962)
