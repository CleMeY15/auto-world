# Répétition de la mise à jour du catalogue membre

Le 30 novembre 2026, le site sert le catalogue membre `815934c0791937044fff26642c3091d9f8e5a191`. Le gestionnaire a refusé la préparation de `c1602aabceb5054ff610c66009aeca0d0c735031`, arbre `230f478329dd156c9b51ea1e838ea1a09152682c`, au contrôle du périmètre d’acquisition. Les deux workflows du push ont réussi. [CI](https://github.com/CleMeY15/auto-world/actions/runs/46320075525) · [Compatibilité](https://github.com/CleMeY15/auto-world/actions/runs/46320075575).

## Parcours exercés sur le VPS en isolation

| Parcours | Résultat observé |
| --- | --- |
| Recherche, fiche et favoris | Le candidat a passé 50 contrôles navigateur sur des annonces fictives avec Chromium et WebKit aux tailles mobile et bureau. La suite a enregistré 24 mesures de performance. |
| Favori en session | Dans Chromium, l’annonce ajoutée au clavier figure dans les favoris et son lien pointe vers la bonne fiche. Avec le même produit et le même catalogue, supprimer la transmission de la portée de session rend le bouton indisponible. La sonde détecte cette régression. |
| Retrait d’un lot | En HTTPS, la même session a d’abord trouvé une annonce à 12 345 €. Après retrait du lot fictif, la recherche est vide et la fiche déjà ouverte renvoie HTTP 404. Une autre annonce à 9 876 € reste lisible. Après déconnexion, la fiche précédemment retirée renvoie HTTP 401. nginx, Django, Next, le lecteur et PostgreSQL ont servi les réponses. L’autorisation des lots a été fournie par le registre de test. |
| Restauration | Le frontal HTTPS a servi l’ancienne version reconstruite, la candidate puis l’ancienne. Sur une copie du gestionnaire, onze tests de transaction et trente tests historiques ont réussi. Les commandes de gestion des unités étaient simulées lors des essais d’interruption. |

Les deux builds de répétition ont été construits depuis des exports Git avec le lockfile du dépôt. Le lecteur, sa requête SQL et la bibliothèque du registre ont été vérifiés sur ces arbres. L’inventaire couvre 371 chemins modifiés entre le produit installé et le candidat. Le gestionnaire construit une archive du dépôt entier. Les changements débordent le périmètre du profil actuellement admis pour les livraisons ordinaires du catalogue.

## Reprise

Le dossier d’exploitation privé du 30 novembre réunit les journaux, les empreintes, les essais négatifs et les correctifs proposés pour le frontal, les sondes et la sélection des workflows. La revue indépendante a demandé de vérifier la relecture effective d’un favori. Après correction, le parcours et sa régression volontaire ont été vérifiés sous Chromium. Le reçu attendu du candidat exige ce résultat en préparation et après bascule.

La prochaine étape est la qualification d’un profil versionné pour les entrées utilisées par cette livraison, en conservant le contrôle du socle d’acquisition. L’admission du candidat, son installation, la restauration gérée sur le VPS et le verdict en session sur le domaine restent ouverts. La mise à disposition de la recette synthétique depuis un appareil relève de TASK-0200. [Procédure du catalogue](../operations/PRIVATE_CATALOG_RELEASE.md) · [Recette synthétique](../../roadmap/tasks/TASK-0200-recette-privee.md).
