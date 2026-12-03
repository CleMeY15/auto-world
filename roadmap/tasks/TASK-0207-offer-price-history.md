# TASK-0207 — Historique daté des prix publiables d’une même offre

## Brief et ressources

Tranche privée synthétique en réalisation. Responsable unique Codex gpt-6.2-astra/high, branche t3/offer-price-history, parent 437386cc. Les correctifs de revue 0208 du coordinateur sont absents de cette base. La fiche et le budget 0205 y sont disponibles. Voir [ADR-0042](../../docs/decisions/ADR-0042-offer-price-history.md). Revue indépendante et qualification intégrée attribuées au coordinateur.

## Acceptation et exécution

Ouvrir une fiche admise, déplier la liste, lire une ou plusieurs preuves datées et poursuivre vers le budget ou la galerie. Vérifier chargement, vide, montant inconnu, limite, panne, hors ligne et réessai. Contrôler révocation, rétention, prix exacts, contradictions et suspension de fenêtre. La frontière sensible est la republication historique.

1. Installer deux vues de lecture additives sur le DDL historique de recette et éprouver les droits et le retrait.
2. Relire la fiche, les enregistrements et les autorisations, valider un DTO dédié puis afficher la section à la demande.
3. Qualifier PostgreSQL/Python, build privé du graphe, lint/types/unit du web, Chromium et WebKit mobile et bureau, clavier, axe et grossissement.

Ressources locales exclusives, sockets et ports éphémères, commandes sérialisées. Réexaminer après deux échecs identiques. Coût inconnu. La [validation](../../docs/validation/TASK-0207.md) porte les commandes, artefacts et limites. Le coordinateur conserve les gates globaux et la décision finale.

## Intégration au 30 novembre 2026

Source enfant 41a19e15 intégrée à a5ffd206. Deux revues distinctes, corrections et qualification locale complète décrites dans la [validation](../../docs/validation/TASK-0207.md), dont horloge indépendante, maintenance SQL, matrice par défaut et HTTPS avec bibliothèque active. État : qualification de livraison en cours, pas Done. Capacité désactivée par défaut ; activation et gates source/main séparés.
