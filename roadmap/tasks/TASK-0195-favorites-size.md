# TASK-0195 — Préserver les favoris hors budget de lecture

P1 · Responsable web démo · Acceptée sur le prototype V1 synthétique à `f94c3ad5`. Base `d5242e56`, favoris de démo et espaces de stockage intégrés. Le [contrat des favoris](../../docs/decisions/ADR-0016-synthetic-web-flow.md) s’applique aux espaces offline et prototype.

## Contrat

Après hydratation ou réception d’un événement de stockage, une valeur de version future ou de plus de 8 192 octets UTF-8 reste intacte. L’ajout, le retrait et l’annulation restent disponibles en mémoire. « Mes listes » explique leur portée et masque la réinitialisation. Au-delà du budget, même une valeur qui ressemble à de la V1 reste protégée. Le store ne cherche pas le marqueur dans un préfixe ou dans le reste du document. La longueur UTF-16 permet de refuser immédiatement les très grandes chaînes, avant encodage UTF-8 ou analyse JSON.

Dans le budget, la version est lue avant d’appliquer la forme V1. Seule la sérialisation canonique d’au plus 100 identifiants valides et distincts est admise. Une V1 corrompue reste réinitialisable sur demande. Aucune migration ni collecte du contenu local. Revenir au décodeur précédent réintroduirait le risque de suppression pour les valeurs hors budget.

## Preuves

- Sur la base, dans les deux espaces, le store réel a lu un JSON valide de 8 232 octets contenant 4 100 « é » avant le marqueur V2. Résultat : `hydrate() → corrupt`, `reset() → true`, clé supprimée.
- Le [test des frontières](../../apps/web/test/demo-favorites-size.test.mjs) vérifie 8 191, 8 192, 8 193 et 1 000 000 octets avec marqueur final, en V1 et V2, dans chaque espace. Il compare la valeur stockée après les mutations en session et après le reset. Il couvre aussi l’arrivée de la valeur après hydratation d’une clé vide, les doublons de membres V1 et les extensions de schéma V2.
- Compilation TypeScript des tests puis `node --test apps/web/test/demo-favorites{,-size}.test.mjs` : 24/24. Typecheck web et ESLint des trois fichiers de code et de test réussis.
- Inspection locale de `/demo#saved`, avec la valeur de reproduction, à 390 × 844 et 1 440 × 900. Note de récupération lisible et exposée comme note accessible, bouton de reset absent, aucun débordement horizontal.

## Versions contradictoires sous la limite

La première revue a reproduit la suppression après lecture d’un objet contenant deux champs de version, d’abord 2 puis 1. Le même objet avec les champs inversés était protégé. Avant d’autoriser la réinitialisation d’un objet V1 invalide, le décodeur vérifie désormais si l’un de ses champs de version de premier niveau désigne une version future. La vérification porte uniquement sur du JSON syntaxiquement valide et déjà borné à 8 192 octets. Les noms de champs et valeurs imbriqués, ainsi que les mentions dans du texte, restent distincts de la version de l’enveloppe.

Le test de régression échoue sur la première révision. Après correction, deux déclarations contradictoires sont préservées dans les deux ordres, à l’hydratation comme après notification. Le double marqueur V1 reste récupérable sur demande. Le test couvre aussi un nom de champ échappé, la notation exponentielle et une seconde déclaration nulle. Les 25 tests ciblés du store et de ses frontières de taille réussissent.

## Déclaration numérique au-delà de la précision de JavaScript

La revue de la lecture commune a identifié un cas supplémentaire. Avec `{"schemaVersion":1.0000000000000001,"listingIds":[]}`, la première version du correctif rendait encore `corrupt` et le reset effaçait la clé. Favoris reprend le lecteur partagé de TASK-0196 avec son propre plafond de 8 192 octets pour l’admission et l’inspection. Le test vérifie cette fraction et sa forme exponentielle avant un second marqueur V1, à l’hydratation et après notification. Le test échouait sur la tête précédente. Après intégration de TASK-0196, les 33 tests ciblés de favoris, de frontières de taille et de lecture des versions réussissent, ainsi que le lint, la compilation TypeScript des tests et le build web. La lecture des identifiants, la resérialisation exacte de la V1 et les opérations de session restent propres aux favoris. [Lecteur partagé](../../apps/web/src/demo/stored-envelope.ts)

## Jonction à l’intégration

Les [écritures successives de #337](https://github.com/CleMeY15/auto-world/pull/337) et la [reprise de session de #338](https://github.com/CleMeY15/auto-world/pull/338) touchent le même store. À la reprise, appliquer la classification de `decode` à chaque relecture qu’elles introduisent et conserver le veto d’écriture et de reset pour le statut protégé. Rejouer les tests de frontières avec leurs suites de concurrence et de quota. Les index centraux, la surveillance, la revue indépendante et la fusion relèvent du coordinateur.

## Qualification sur main

Les quatre workflows du push ont réussi dès la première tentative. Les 16 combinaisons de taille, de version et de mode vérifient la conservation des octets à l’hydratation et après notification. Chromium et WebKit confirment que la réinitialisation explicite reste disponible pour la V1 corrompue et que la V2 est protégée. [Tests du stockage](https://github.com/CleMeY15/auto-world/actions/runs/46224574307/job/141226619252) · [CI navigateur](https://github.com/CleMeY15/auto-world/actions/runs/46224574307) · [Bilan des quatre workflows](https://github.com/CleMeY15/auto-world/pull/341)
