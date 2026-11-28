# TASK-0154 — Copier le lien membre d’une annonce

Responsable de réalisation : Codex web. Livraison et revue indépendante : coordinateur.
Base : `7c7874e9a595665a7455f02837841ff89c022c61`. Dépendances présentes : fiche privée avec contrôle d’identifiant et relecture par le lecteur, favoris de session (0151), fenêtre et historique de pagination (0152).

## Définition de prêt

Un membre ouvre une annonce depuis ses résultats filtrés ou ses favoris, copie son lien puis retrouve sa liste d’origine. Le destinataire connecté ouvre l’état actuel de la fiche. Seuls l’origine du navigateur et le chemin de l’identifiant admis composent le lien. La passerelle conserve le contrôle de session à chaque ouverture. Les pages d’erreur et les fiches retirées ne proposent aucun partage.

L’action explicite annonce l’attente, la réussite confirmée ou la copie manuelle. Sans JavaScript le membre peut copier l’adresse du lien natif. Le périmètre comprend la fiche, son composant et son style local, un parcours isolé et ses preuves. Contrats : `listing-id.ts`, `reader.ts` (fetchDetail, windowPath), PRODUCT_UX, DESIGN et PRIVATE_CATALOG_RELEASE.

## Qualification prévue

Valider sur fixtures le parcours résultats → fiche → copie → nouvelle lecture, le retour exact, les cas de retrait, lecteur indisponible, presse-papiers refusé ou absent et JavaScript désactivé. Vérifier clavier, axe, reflow, pixels téléphone/bureau et budgets LCP/CLS. Exécuter les contrôles web dans le checkout dédié. La décision de livraison appartient au coordinateur. [Recette](../../docs/validation/TASK-0154.md).

État : validation locale réussie. Revue fonctionnelle et visuelle indépendante, contrôles de PR et décision de livraison en attente.
