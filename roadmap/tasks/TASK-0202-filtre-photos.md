# TASK-0202 — Afficher les annonces avec photos dans le délai du lecteur

P1, en cours sur fixtures. En préparant la mise à jour du catalogue membre, la lecture ordinaire a répondu HTTP 200 et le filtre avec photos HTTP 503. Une répétition sur 2 200 annonces fictives des deux origines reproduit l’échec sur la version installée et sur le candidat `c1602aab`. Le parcours concerné est une recherche avec le critère « Avec photos », sa pagination et l’ouverture d’une galerie.

Le lot dépend du [filtre du catalogue membre](../../connectors/leboncoin-spike/rust-export/README.md#filtres-du-catalogue-connecté) et de la [projection privée déjà intégrée](../../docs/decisions/ADR-0037-private-postgres-catalog.md). Base `c1602aab`, branche `fix/task-0202-filtre-photos`. Responsable Codex gpt-6.2-astra / ultra, revue données et SQL en contexte distinct. Une instance PostgreSQL jetable par essai sur le checkout du lot. Coût inconnu.

## Critères de livraison

- Une petite page filtrée rend HTTP 200 sur un corpus dont les longues galeries dépassent le délai de la requête précédente. Le lecteur conserve son plafond SQL de 3,5 secondes.
- Une photo autorisée après une référence invalide suffit. Une galerie vide, entièrement invalide ou retirée ne rend pas l’annonce éligible. L’ordre et le dédoublonnage des photos retournées sont préservés.
- Les contrôles PostgreSQL existants couvrent la recherche, les filtres combinés, les curseurs et la révocation de lots. La restauration applicative utilise la requête précédente. La mise en ligne et le contrôle sur le domaine suivent la [procédure du catalogue](../../docs/operations/PRIVATE_CATALOG_RELEASE.md).

[Validation du lot](../../docs/validation/TASK-0202.md).
