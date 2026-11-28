# TASK-0176 — Partager une comparaison membre

P1 · Share · réalisation web par Codex gpt-6.2-astra / ultra sur `t3/member-comparison-sharing`, base `d26cb7f3`. Le coordinateur assure la revue et la décision de livraison.

Depuis une comparaison admise, copier explicitement un lien vers deux ou trois annonces. Un autre membre doit retrouver les colonnes dans le même ordre avec les valeurs admises au moment de sa lecture. Ses favoris et sa sélection lui restent propres.

## Contrats et plan

1. Utiliser le chemin Favoris déjà protégé par la passerelle ([ADR-0037](../../docs/decisions/ADR-0037-private-postgres-catalog.md), [ADR-0038](../../docs/decisions/ADR-0038-private-catalogue-favorites.md)). Le seul paramètre du lien, `comparer`, contient deux ou trois identifiants distincts du lecteur, en décimal canonique, séparés par une virgule.
2. Réutiliser la copie membre de TASK-0154, le principe de lien propre de TASK-0153 et le tableau avec double contrôle de TASK-0160, indépendant de la collection de TASK-0151. Le précédent synthétique TASK-0113 reste dans le mode de démonstration.
3. Vérifier les bornes et le parcours clavier dans deux contextes de session sur fixtures loopback. Contrôler la copie confirmée, le champ manuel sélectionné, le chargement, les valeurs actualisées, le lien invalide, le refus de session, le retrait, la panne et le retour aux favoris personnels. Un échec écarte le tableau entier. Inspecter les pixels mobile et bureau suivant PRODUCT_UX et la DoD.

Au retour d’un lien reçu dans le même onglet, les cases personnelles retrouvent leur ordre après une nouvelle lecture des favoris admis. Terminer une comparaison personnelle libère la sélection. Sans JavaScript, le destinataire peut rejoindre les annonces en HTML depuis le lien reçu.

[Validation locale](../../docs/validation/TASK-0176.md). Retour arrière par réversion du changement web. Aucune migration ni modification des droits.
