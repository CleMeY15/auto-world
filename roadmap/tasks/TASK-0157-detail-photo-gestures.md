# TASK-0157 — Balayer les photos d’une fiche

## Brief / Definition of Ready

P1, parcours membre sur fixtures. Base acceptée `7c7874e9`, branche
`codex/task-0157-detail-photo-gestures`. Le composant de fiche et le précédent
tactile des cartes sont présents sur cette base. Exécution Codex GPT-6.2-astra,
effort ultra. Coordination, revue indépendante et suivi global par le parent.

Le membre ouvre une fiche, balaie la photo pour avancer ou reculer d’une
position et peut continuer à faire défiler la page verticalement. Aux deux
bornes, la sélection reste en place. Au clavier, les flèches fonctionnent
depuis les boutons et y conservent le focus. Le compteur annoncé, le lien
original, le chargement, les erreurs, le hors-ligne et la relance gardent
leur contrat. Une seule photo ne demande aucune navigation.

## Plan et acceptation

1. Reprendre le seuil, la dominance horizontale et le comportement tactile
   de la carte de résultats dans le seul composant photo de la fiche.
2. Partager le déplacement borné entre boutons, clavier et geste. Seule la
   photo sélectionnée déclenche une requête. Aucun changement de lecteur.
3. Vérifier la route avec des fixtures interceptées, trois photos pour
   détecter un saut double, défilement vertical, bornes, focus et lien.
   Inspecter les pixels mobile et bureau. Laisser les suites générales à la CI.

Contrats : [UX](../../docs/PRODUCT_UX.md), [design](../../DESIGN.md),
[catalogue privé](../../docs/operations/PRIVATE_CATALOG_RELEASE.md),
[DoD](../../docs/DEFINITION_OF_DONE.md). Ressources propres au checkout :
build web local, socket temporaire, port loopback éphémère et test dédié.
Retour arrière par réversion du commit, sans migration. Voir la
[validation](../../docs/validation/TASK-0157.md) pour les limites de recette.
