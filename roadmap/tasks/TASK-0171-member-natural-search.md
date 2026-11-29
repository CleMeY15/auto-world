# TASK-0171 — Retrouver une annonce membre avec des mots dans tout ordre

P1 · Responsable : lecteur du catalogue membre · Validation locale sur fixtures, revue et livraison en attente. Base `origin/main@b476e783`.

Le membre saisit « 2021 Clio » ou « Renault 2021 », valide le formulaire puis parcourt les résultats. « Citroen » doit retrouver Citroën. Un terme absent, une saisie de ponctuation seule ou un lot retiré doivent laisser la recherche vide. Les fragments déjà acceptés, les filtres, le tri et les pages successives restent utilisables.

Le lecteur PostgreSQL et le parcours de partage membre sont présents sur la base de départ. Le changement porte sur les quatre champs déjà publiés et le double de recherche du parcours membre. Les contrats applicables sont [ADR-0037](../../docs/decisions/ADR-0037-private-postgres-catalog.md), le précédent [TASK-0120](TASK-0120-keyword-search.md) et le [contrat UX](../../docs/PRODUCT_UX.md).

La recette exerce le lecteur réel sur PostgreSQL isolé avec des observations synthétiques, vérifie les identifiants et curseurs exacts, puis examine le plan sur le lot de volume. [Preuve et limites](../../docs/validation/TASK-0171.md).
