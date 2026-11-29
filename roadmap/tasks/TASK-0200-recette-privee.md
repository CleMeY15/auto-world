# TASK-0200 — Ouvrir la recette synthétique depuis autofind.tech

P1, en préparation. Le propriétaire a autorisé un accès de recette distinct sur autofind.tech, protégé par connexion, avec uniquement des annonces fictives. Base `d7bec8ec`. Responsable intégration Codex gpt-6.2-astra / ultra, revue indépendante en contexte distinct. [Recette acceptée](../../docs/RECETTE_PROTOTYPE_V1.md) · [Contrat du prototype](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md) · [Accès nominatif](../../docs/decisions/ADR-0035-private-synthetic-web.md).

1. Préparer un build distinct avec le préfixe fixe `/recette` pour la page, les assets et les lectures synthétiques. Vérifier que le build standard conserve ses chemins.
2. Qualifier sur loopback l’affichage du build et le routage. Fournir à l’administrateur les chemins à protéger, l’identification de la révision et le contrôle de reprise. Aucune modification du catalogue installé ni utilisation de son lecteur de données.
3. Une fois la transaction latérale disponible dans le publisher, installer le candidat revu derrière le contrôle de session, tester en anonyme et en session l’adresse de recette, les valeurs de TASK-0199 et la continuité du catalogue. Consigner le reçu avant de communiquer une URL active.

Le publisher installé propose une seule destination active. Son extension et le raccordement d’un backend synthétique dédié sont à la charge du rôle administrateur. Le passage en ligne et le verdict utilisateur restent des gates séparés. Aucune admission d’image déduite. Un seul checkout d’écriture, ports loopback disponibles uniquement. Coûts inconnus. Réévaluer après deux échecs identiques. [Validation](../../docs/validation/TASK-0200.md).
