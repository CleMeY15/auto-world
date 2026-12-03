# TASK-0208 — Favoris et recherches retrouvés entre appareils

## Brief / Definition of Ready

- **READY pour réalisation isolée**, P1/J3 ; développement autonome demandé par le propriétaire. Activation hébergée séparée, pas de Done implicite.
- Parcours : depuis les résultats enregistrer une offre et une recherche ; les retrouver après reconnexion ou dans une seconde session du même compte ; supprimer et retrouver la suppression ; un autre compte reste isolé. Le suivi/notification n’est pas déclenché par ces actions.
- Dépendances disponibles : ADR-0046, TASK-0213, identité Django privée, lecteurs admis et composants Favoris/recherches de `6dcc3e15`, [ADR-0041](../../docs/decisions/ADR-0041-private-member-library.md), [ADR-0038](../../docs/decisions/ADR-0038-private-catalogue-favorites.md), [UX](../../docs/PRODUCT_UX.md), [DESIGN](../../DESIGN.md), [DoD](../../docs/DEFINITION_OF_DONE.md). L’historique, 0200/0199 et les canaux externes ne bloquent pas la réalisation sur fixtures. 0206 s’intègre séparément : conserver l’interface de comparaison et la portée de session.
- Responsable intégration : Codex gpt-6-astra/ultra ; réalisation T3 isolée Codex gpt-6.2-astra/high à confirmer dans le résultat ; revue indépendante identité/migration et UX sur source figée. Risque élevé, frontière compte et données personnelles.
- Base : dernier commit propriétaire contenant ce brief. Un writer dans le checkout T3. Propriété : nouvelle app `infra/private-web/member_library/`, auth/frontal/settings/package/runbook/tests nécessaires ; modules web nouveaux pour bibliothèque et adaptateurs des providers Favoris/recherches, tests et workflow dédiés ; cette fiche et sa validation. Pas de modification du projet original sale.
- Coordination fichiers : ne pas écraser le travail 0206 dans `favoris/comparison.tsx`, `comparison.css`, route `favoris/lecture/route.ts`, champs du DTO `ComparedFavorite`, résultats `page.tsx`, ni le runner catalogue partagé/fixtures. Leur API existante doit rester compatible ; ajouter les types bibliothèque dans un nouveau module. Le parent intègre le comparateur et le runner. Aucun changement de budget/fiche historique nécessaire.
- Ressources : dépendances, SQLite fichier, sockets, ports loopback/TLS et processus propres ; mesurer les ports disponibles, ne pas arrêter ceux d’une autre tâche. Mode actif uniquement dans les fixtures. Pas de compte réel créé/supprimé, pas de modification de services, politique, secret, publisher ou base réels. Budget coût inconnu ; réévaluation après deux échecs identiques sans nouvelle information.

## Acceptation et vérification

| Critère | Preuve attendue |
| --- | --- |
| Persistance réelle | A1 crée favori/recherche, A2 les retrouve après redémarrage autorité ; B vide ; suppression visible en A2 ; ordre et bornes 12/8 conservés |
| Sources mixtes | Favoris et recherche mixtes Leboncoin + Le Parking ; révocation Le Parking isolée |
| Isolation et CSRF | Cookies même origine, véritable middleware, portée de page périmée refusée, mauvais/missing CSRF refusé, aucune identité client ; réponses no-store et logs sans contenu privé |
| Concurrence et erreurs | Deux connexions SQLite fichier, dernier emplacement concurrent, 409 révision périmée, verrou borné, réponse perdue/relecture, ancien retrait non annulé par rejeu ; offline n’affiche pas « synchronisé » |
| Compatibilité | Mode désactivé conserve le comportement actuel ; mode actif sans autorité disponible signale l’erreur ; transfert local explicite, version future/corruption intactes ; comparaison ne sauvegarde rien |
| Admission des données | Entrées = références/critères seulement ; lecteur courant pour résumés, retrait anonyme supprimable, panne réessayable ; aucun snapshot prix/photo/identité vendeur |
| Migration et rollback | Installation du package complet, migration d’ancienne base, `migrate --check`, ancien registre d’apps capable de révoquer le compte sur base migrée ; recréation sans collection héritée |
| UI et performance | Parcours HTTPS réel A1/A2/B, deux navigateurs et mobile/bureau, clavier, focus, 320 px/200 %, captures inspectées et axe ; budgets existants sans nouvelle collecte utilisateur |

## Plan, commandes et livraison

1. Revalider ADR, artefact et contrats existants ; figer les commandes réellement disponibles dans la validation avant exécution. Définir format fermé/CAS et corpus partagé ; tests de contrat avant UI.
2. Implémenter app/migration/endpoints et adaptateurs UI complets sous indicateur désactivé par défaut. Qualifier tôt la concurrence et le rollback d’autorité ; ne pas simuler ces preuves dans un simple mock Next.
3. Qualifier trois contextes HTTPS A1/A2/B, UX et frontières, consigner les premières propositions/échecs ; livrer commit local et preuves pour revue indépendante. Pas de sous-délégation, push, PR ou activation depuis l’enfant.

Outillage connu : `pnpm install --frozen-lockfile`, Django 5.2.9 et Gunicorn disponibles dans `/usr/bin/python3`, nginx privé `/opt/aw-private-web/bin/nginx`, OpenSSL et caches Playwright. Réutiliser `infra/private-web/test/catalog.py` et `test/stack.py` ; si un nouveau banc est plus isolé, en documenter la commande exacte. Ne pas installer ou remplacer de dépendance sans nécessité démontrée.

Gates sérialisés : tests Django/SQLite et paquet installé ; lint/types/tests web ; build privé avec indicateur actif puis scénario HTTPS ; build/matrice mode désactivé ; secrets/diff. Régressions auth/frontière existantes maintenues. Les gates globaux et CI finaux restent au coordinateur, aucune suite n’est réputée passée par défaut. Tout nouveau job de CI général a `timeout-minutes: 360`.

Créer `docs/validation/TASK-0208.md` d’après le [modèle](../../docs/validation/TEMPLATE.md). Retour : SHA/tree, mode réellement testé, commandes, captures absolues, limites, patch d’intégration éventuel, ressources arrêtées. Instrumentation : statuts/durées agrégés seulement. Migration/rollback selon ADR, pas de restauration de base auth ancienne. Dépendances d’activation publisher, sauvegardes et réception sur domaine explicitement conservées pour le parent ; aucune confirmation routinière du propriétaire requise pour continuer le code isolé.

### Remise locale au coordinateur, 30 novembre 2026

Réalisation sur la base demandée `4296184a9f8edeacbe8855157ef08d1c52e3b7f5`, branche `t3/persistent-member-library`, Codex gpt-6.2-astra/high. L’autorité Django pilote le mode via le frontal pour les deux routeurs Next. Les tests isolent identité, transport et persistance avec fixtures et deux workers. Les commandes et les résultats effectivement obtenus figurent dans la [validation locale](../../docs/validation/TASK-0208.md). Revue indépendante et intégration 0206 à la charge du parent. L’activation hébergée requiert une transaction publisher revue, une politique de sauvegarde vérifiée et la réception sur le domaine.

Intégration parent du 30 novembre : corrections de revue et qualification HTTPS/catalogue locales acquises, [reçu commun](../../docs/validation/BUYER-INTEGRATION-2026-11-30.md). Statut en qualification de livraison, pas Done.
