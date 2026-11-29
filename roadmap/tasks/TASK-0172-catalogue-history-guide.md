# TASK-0172 — Demander l’historique depuis une fiche catalogue

P1 · Responsable application web · Validée localement sur fixture, en attente de revue.

## Parcours et critères

Depuis une fiche admise, l’acheteur ouvre le guide HistoVec de TASK-0115 puis y trouve le modèle de message à adresser au vendeur. Le lien secondaire suit le bouton vers l’annonce et annonce le nouvel onglet. La fermeture du guide retrouve la fiche d’origine, son défilement et son retour aux résultats filtrés ou aux favoris.

Le contrôle est un lien natif vers un chemin interne fixe. Son libellé reste valable lorsque le pays d’immatriculation est inconnu. Seul le titulaire peut fournir le rapport. Les états retrait et panne du lecteur excluent cette action. Le périmètre couvre la navigation vers le guide, sans envoi, acquisition ni transmission d’identifiant.

## Dépendances et vérification

La fiche du catalogue privé et le [guide TASK-0115](TASK-0115-official-history-guide.md) existent sur la base main `0b5c81ca`. Contrats de référence : [expérience produit](../../docs/PRODUCT_UX.md), [Vehicle Intelligence](../../docs/VEHICLE_INTELLIGENCE.md) et [DoD](../../docs/DEFINITION_OF_DONE.md).

Tester sur une publication fictive les deux provenances, le clavier, le fonctionnement sans JavaScript, le retrait, la panne et la destination réellement ouverte. Vérifier le rendu mobile et bureau. [Résultats, captures et transposition PR307](../../docs/validation/TASK-0172.md).
