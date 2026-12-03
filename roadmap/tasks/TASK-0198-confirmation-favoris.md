# TASK-0198 — Préserver les favoris modifiés pendant une confirmation

P1 · `DONE_FOR_V1_PROTOTYPE` sur `main@18f6ccd8` · [Acceptation de la livraison](https://github.com/CleMeY15/auto-world/pull/345#issuecomment-7260596561). Responsable et exécutant web Codex gpt-6.2-astra, effort ultra. Branche `fix/task-0198-confirmation-favoris` sur `919a43ca`. Les [écritures successives](https://github.com/CleMeY15/auto-world/pull/337), la [session après quota](https://github.com/CleMeY15/auto-world/pull/338) et la [protection des versions futures](https://github.com/CleMeY15/auto-world/pull/341) sont acceptées sur main. Lors de la sélection, aucune PR ouverte ne couvrait la confirmation globale.

## Parcours et acceptation

Dans « Mes listes », A demande à effacer ses favoris. B ajoute un favori. L'accord donné pour l'ancienne liste pourrait supprimer cet ajout. Le [contrat des favoris](../../docs/decisions/ADR-0016-synthetic-web-flow.md) exige une confirmation explicite.

1. Lier la confirmation à la vue présentée et vérifier la valeur courante lors de la suppression. Tester une écriture terminée avant le clic, avec et sans notification de stockage, dans les deux espaces. Préserver exactement les octets, y compris après remplacement d'une valeur illisible.
2. Annoncer l'annulation et garder un point de reprise au clavier. Une nouvelle confirmation sur la liste actualisée permet de l'effacer. Vérifier la récupération d'une valeur corrompue inchangée et le veto pour les versions futures.
3. Exécuter les tests du store et du parcours navigateur, examiner le rendu mobile et bureau, puis lint, types, tests et build web en série. Revue Codex indépendante du code et des pixels, contrôles de PR puis de main selon la [DoD](../../docs/DEFINITION_OF_DONE.md).

Même interface pour les favoris hors ligne et persistants. Réutiliser les boutons, la région d'annonce et les états de stockage du [parcours web](../../docs/PRODUCT_UX.md). Le stockage navigateur est synchrone par opération et ne fournit pas de transaction inter-onglets. Aucune migration, télémétrie d'identifiant ou opération serveur. Retour arrière par revert ciblé. Checkout dédié, ports de test locaux disponibles uniquement, CI générale existante. Coûts inconnus. Réévaluer le diagnostic après deux échecs identiques. [Validation](../../docs/validation/TASK-0198.md).
