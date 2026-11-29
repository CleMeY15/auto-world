# ADR-0039 — Recette du prototype persistant derrière la connexion AutoFindex

Décision de périmètre du 29 novembre 2026. Le propriétaire souhaite pouvoir effectuer [la recette V1](../RECETTE_PROTOTYPE_V1.md) depuis son appareil et a autorisé sa mise en service privée sur autofind.tech. Le domaine sert déjà un catalogue membre. La commande de publication installée remplace ce catalogue et sa préparation temporaire s’arrête à la fin du contrôle. [Publication du catalogue](../operations/PRIVATE_CATALOG_RELEASE.md).

## Chemin et responsabilités

L’entrée prévue est `/recette/demo`. Django vérifie la session nominative de l’[entrée privée](ADR-0035-private-synthetic-web.md) à chaque lecture. Le frontal dirige les seules routes de recette admises vers un deuxième socket Unix. Il reconstruit les en-têtes destinés à Next. Les identifiants de connexion et la portée des favoris du catalogue restent auprès des services qui les utilisent.

Le candidat Next est construit avec un préfixe fixe. Il lit le profil de 1 000 publications du [prototype persistant](ADR-0032-persistent-web-prototype.md) dans une instance de recette dédiée. L’API écoute sur le loopback de son propre espace réseau. Les services de développement du VPS et le lecteur du catalogue membre sont hors de ce chemin. Les recherches, favoris et comparaisons synthétiques restent sur le navigateur. Le HTTPS et la déconnexion relèvent de l’autorité existante sur cette origine.

La transaction à deux destinations relève de l’administrateur du publisher. Il gèle les versions du produit de recette, du jeu de données et du frontal, prépare la pile en privé, puis qualifie les deux parcours avant bascule. Une indisponibilité de la recette ferme son accès. La restauration concerne le second routage et ses services. Les admissions d’images, de données et d’exploitation continuent de suivre leurs contrats. [Dossier de mise en service](../operations/PRIVATE_RECETTE.md).
