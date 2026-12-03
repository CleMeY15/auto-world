# ADR-0041 — Retrouver sa sélection entre sessions du même compte

30 novembre 2026. Décision de réalisation isolée pour [TASK-0208](../../roadmap/tasks/TASK-0208-member-library.md), après demande explicite de développement autonome. Analyse des contrats en contexte Codex gpt-6.2-astra/high ; auteur/intégrateur du cadrage gpt-6-astra/ultra. Revue indépendante de l’implémentation et admission hébergée encore requises.

## Contexte et résultat

[ADR-0038](ADR-0038-private-catalogue-favorites.md) protège des collections de session/onglet par une portée HMAC éphémère. Django possède déjà les comptes ; créer une nouvelle identité ou rendre cette portée stable n’est pas nécessaire. Le membre doit retrouver ses favoris et recherches depuis deux sessions de son compte, sans qu’un autre compte puisse les lire ou les modifier.

Cette tranche conserve des références et des critères choisis. Elle ne stocke ni fiche, ni image, ni prix observé, et ne déclenche aucun suivi ou message. Les préférences de suivi et événements durables restent le lot suivant ; un favori ne vaut jamais abonnement.

## Sources

Selon [ADR-0046](ADR-0046-private-catalog-leparking.md), une référence d’offre respecte une des deux formes de `listing-id.ts` : décimal ASCII `[1-9][0-9]{0,19}` ou `lp-[A-Z0-9]{8}`. Le quota commun à toutes les sources est de 12 favoris et 8 recherches, dans l’ordre conservé. Le critère canonique `source` vient en tête et détermine les règles de critères applicables. Curseur et pagination sont exclus. Une source révoquée ou indisponible rend anonymes ses seules entrées et laisse l’autre source consultable. La voie Leboncoin reste gelée selon ADR-0043.

## Stockage et concurrence

- Ajouter une app Django privée `member_library`, migration additive dépendant de `AUTH_USER_MODEL`. Une ligne par compte : relation unique, format versionné, révision monotone et document JSON borné. Conserver l’ordre, au plus 12 identifiants de publication et huit recherches. Une recherche contient nom et critères canoniques existants, jamais URL arbitraire ou pagination.
- Sans ligne : état initial de révision zéro. Garder la ligne vide et sa révision après le dernier retrait pour empêcher qu’une ancienne commande redevienne valide. L’effacement du compte retire la collection.
- Une commande change une entrée déterminée à partir de la révision lue ; aucun remplacement global par un snapshot client. Valider les bornes sur l’état lu et écrire par comparaison de révision (`UPDATE … WHERE owner_id = … AND revision = …`). Une création concurrente est protégée par la contrainte unique. 409 sur conflit ; relecture avant nouvelle action. Un verrou SQLite transitoire après délai borné rend 503 réessayable. Tester deux connexions fichier, pas seulement une base en mémoire : deux workers existent en exploitation.
- Ne pas rejouer automatiquement une mutation après réponse perdue. Relire et réconcilier l’état ; une ancienne commande ne recrée pas une entrée retirée par une session plus récente.
- Définir un corpus partagé Python/TypeScript pour critères actuels : champs autorisés, ordre canonique, unités numériques, bornes/croisements, Unicode, marque/modèle, nom de 1 à 40 unités selon la sémantique actuelle du client et limites de taille. Refuser les champs inconnus, répétitions, critères non canoniques et navigation. Réutiliser la représentation du catalogue, pas celle des fixtures du prototype.

## HTTP et frontière de session

Deux routes exactes de l’autorité, même origine : GET `/acces/collection` et POST JSON `/acces/collection/modifier`. Un indicateur explicite, désactivé par défaut, contrôle cette capacité en mode catalogue. L’interface connaît le mode courant depuis le serveur ; serveur et UI ne doivent pas diverger silencieusement. Indiquer ce mode dans les recettes de build/qualification.

- L’identité vient exclusivement de `request.user`, jamais d’un identifiant envoyé par le client. Le serveur compare une portée de page attendue, dans l’en-tête `X-Aw-Expected-Scope`, au HMAC de **la session courante** avant lecture ou écriture. Ce HMAC reste éphémère et n’est pas un jeton d’authentification. Un onglet de A ouvert avant connexion à B reçoit un refus et abandonne ses réponses périmées.
- Le GET authentifié retourne l’état, la révision et un jeton CSRF masqué obtenu par `get_token(request)`. Ce jeton reste en mémoire et accompagne la mutation dans `X-CSRFToken`. Les cookies conservent leurs protections Secure/HttpOnly/SameSite actuelles. Aucun secret ou identifiant de compte n’est ajouté au produit.
- Le frontal conserve sa règle stricte d’origine POST et son filtrage d’en-têtes ; ajouter explicitement Origin/Referer/Content-Type/X-CSRFToken/X-Aw-Expected-Scope à la route nécessaire. Middleware CSRF réellement actif, jamais exempté pour faciliter les tests. La réponse CSRF de ces endpoints est une erreur API bornée ; les pages de connexion gardent leur comportement existant.
- Une zone nginx `limit_req` est obligatoire pour POST `/acces/collection/modifier` (par exemple 10 requêtes/minute, burst 10). Le dépassement renvoie 429. Implémentation dans la PR #362.
- Schémas fermés et corps limité en octets à 16 Kio maximum ; statuts précis 400/401/403/405/409/413/415/503. Toutes les réponses, y compris les refus, portent `private, no-store`. Aucune collection, nom de recherche, critère, cookie, portée ou jeton dans les logs ; seuls statut/durée et catégorie agrégée sont admissibles.
- La collection contient des références. Les fiches, résumés, médias et comparaisons passent toujours par le lecteur existant et ses contrôles à chaque accès. Référence retirée : ligne anonyme supprimable ; panne : réessai sans perte de références. Aucune copie de fiche conservée pour contourner un retrait.

## Parcours et compatibilité

Mode désactivé : garder les collections locales actuelles et leurs tests. Mode actif : favoris/recherches gérés par le compte, message de portée clair, chargement/absence/erreur/hors ligne/conflit/suppression explicites. Une panne de l’autorité ne déclenche pas une sauvegarde locale de substitution présentée comme synchronisée.

Au masquage, `pagehide`, sortie de fenêtre visible, déconnexion diffusée ou rotation : suspendre l’exposition des données personnelles et abandonner les réponses d’une génération antérieure. Revalider avant reprise. Un premier chargement déjà authentifié ne doit pas provoquer une nouvelle dépendance critique inutile. Une mutation exige toujours la portée courante, CSRF et la révision. La reprise relit les changements effectués sur l’autre appareil.

Les anciennes collections de l’onglet restent sous leur portée actuelle. Offrir un transfert **explicite**, borné et reconnu, de la session courante ; aucune lecture d’un ancien compte, aucun abonnement implicite. Ne retirer les anciennes entrées qu’après confirmation de sauvegarde. Un état local corrompu ou de version future reste protégé selon ses règles existantes. Le brouillon de comparaison peut conserver sa portée de session ; comparer ne crée pas de favori.

## Conservation, installation et rollback

Les entrées actives restent jusqu’à retrait par le membre ou suppression du compte. Prévoir effacement complet de la sélection du compte et sortie privée minimale pour l’exercice des droits via le circuit opérationnel existant. Ne pas ajouter de collecteur de données ou de sauvegarde automatique. Avant activation hébergée, le runbook doit expliciter la rétention des sauvegardes réellement configurées ; aucune durée ou purge déjà opérante ne sera inventée. Une restauration doit invalider les sessions et préserver retraits/effacements intervenus depuis la sauvegarde ; faute de journal fiable, écarter conservatoirement les anciennes collections et annoncer cette limite de récupération, sans restaurer d’abonnement.

Le rollback ne restaure jamais une ancienne base d’authentification. L’ancien `accounts.py` appelle le collecteur ORM d’une ancienne liste d’apps : il ne connaîtrait pas la nouvelle relation et pourrait échouer à révoquer un compte. Pour SQLite, livrer une migration réversible avec suppression de la collection par trigger `BEFORE DELETE` sur la table d’utilisateur réellement prise en charge, ou une autorité de transition démontrée équivalente. Tester la révocation avec l’ancien registre d’apps sur la base migrée, puis la recréation du même nom. Ne pas supposer que `on_delete=CASCADE` seul fournit cette compatibilité.

Sans migration inverse, la table et ses données restent en place, inaccessibles à l’ancien produit. Pour les effacer, utiliser la commande `library-erase` de la nouvelle version ou la procédure SQL documentée dans le runbook.

L’installation actuelle copie des fichiers Python à plat. L’artefact candidat doit inclure l’app, ses migrations, settings, passerelle, frontal et mode. Tester depuis la copie installée, migrer une base antérieure peuplée, vérifier `migrate --check`, redémarrer puis revenir à l’ancien produit sans perdre la capacité de révocation. L’adaptation du publisher administré et sa revue restent une condition distincte d’activation réelle ; cette ADR n’installe rien sur le domaine.

## Validation et alternatives

Tester Django avec middleware CSRF, SQLite fichier/deux connexions, comptes A/B et deux sessions A1/A2. Le test HTTPS doit traverser vrai frontal + autorité + produit, et non uniquement le double de session du harness Next. Chromium/WebKit, mobile/bureau, clavier/200 %, chargement, erreur, concurrence, réponse perdue, ancien onglet, reprise après masquage/focus, révocation, migration et rollback. Les builds et tests restent sérialisés par checkout ; six heures pour tout nouveau job général de CI.

Alternatives écartées : HMAC stable public, identité client, sauvegarde de fiches, remplacement global de collection, CSRF désactivé, quota contrôlé hors écriture conditionnelle, ancienne base restaurée en rollback. Aucun nouveau fournisseur, service payant ou canal de notification n’est nécessaire à cette tranche.
