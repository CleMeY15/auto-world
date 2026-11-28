# TASK-0159 — Retrouver une recherche du catalogue membre

P1 Garage/recherche. Candidat sur fixtures, branche `t3/session-saved-search`, base acceptée `7c7874e9`. Exécutant Codex gpt-6.2-astra, effort ultra. Le coordinateur assure la revue indépendante et la livraison.

## Parcours et critères d’acceptation

Depuis les annonces, le membre ouvre **Mes recherches**, donne un nom à sa recherche appliquée et choisit de l’enregistrer. Depuis le menu du catalogue il peut la rouvrir en première page ou la retirer. L’ouverture du panneau seule ne crée aucune recherche. Le formulaire de filtres en cours de saisie reste indépendant.

- Partager le parseur et le sérialiseur du catalogue. Garder mots, filtres et tri appliqués. Écarter curseur, historique de pagination, taille de page et présentation HTML. Une recherche sans critère ni tri particulier ne propose pas d’enregistrement.
- Borner la liste à huit recherches distinctes par critères canoniques. Proposer un nom modifiable de quarante caractères maximum. Afficher le périmètre de conservation et les états vide, vérification, succès, limite, refus de stockage, erreur réseau et session indisponible.
- Utiliser la portée de session et le reçu vide existants avant lecture, écriture et réouverture. Invalider l’action en cours quand le document est masqué. Préserver une collection illisible et les données d’une écriture refusée.
- Reprendre la navigation et les contrôles partagés, la fermeture native au clavier et le focus. Vérifier la disposition sur téléphone et bureau, les rôles et la lisibilité. Rejouer la rotation d’une session et un reçu retardé sur fixtures.

## Plan et limites

1. Vérifier sur main les dépendances [ADR-0037](../../docs/decisions/ADR-0037-private-postgres-catalog.md) et [ADR-0038](../../docs/decisions/ADR-0038-private-catalogue-favorites.md). Les listes de la démo synthétique possèdent déjà leur propre contrat.
2. Extraire les fonctions pures existantes et le contrôle de portée. Ajouter un dialogue dédié au menu du catalogue et la collection locale versionnée.
3. Tester le contrat de stockage, la réouverture via le lecteur, les bornes de session et le rendu du build privé. [Commandes, preuves et limites](../../docs/validation/TASK-0159.md).

Le périmètre couvre le produit web sur fixtures. Les comptes, les routes du frontal, les données des annonces, la démo, le partage et la CI relèvent de leurs contrats actuels. Revue confidentialité/UX et suites générales à la charge de la livraison. Coût et temps humain inconnus.

## Livraison sur main

Les recherches enregistrées de TASK-0159 sont acceptées sur fixtures sur `main@0b5c81ca`. Les quatre workflows ont réussi à la première tentative sur l’arbre revu `4d845ef6`, avec 710 parcours UI réussis, dix exclusions existantes, 40 inspections du catalogue privé et les dix phases du prototype persistant. [CI du push](https://github.com/CleMeY15/auto-world/actions/runs/46186617393) · [PR 305](https://github.com/CleMeY15/auto-world/pull/305).
