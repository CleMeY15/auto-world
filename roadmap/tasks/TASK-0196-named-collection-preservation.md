# TASK-0196 — Préserver les collections nommées de la démo

P1 · Responsable implémentation web · Acceptée sur le prototype V1 synthétique à `df25ab37` après contre-revue et qualification du push sur main.

## Reproduction sur la base

Sur `origin/main` à `9efa8b258c454c1767db8dbc526fc33cf79b2139`, les deux reproductions utilisent le store public avec un stockage en mémoire. Pour les recherches, `JSON.stringify({ padding: "é".repeat(8200), schemaVersion: 3 })` occupe 16 432 octets UTF-8. Pour les comparaisons, `{"schemaVersion":2,"schemaVersion":1,"comparisons":[]}` en occupe 54. Dans les deux cas, `hydrate()` retournait le statut `corrupt`, puis `reset()` retournait `{ok:true,scope:"persisted"}` et supprimait la valeur.

## Contrat et acceptation locale

Les contrats de [recherches](TASK-0108-local-saved-searches.md) et de [comparaisons](TASK-0117-saved-comparisons.md) s'appliquent aux deux adaptateurs du moteur de collections nommées.

- L'admission reste limitée à 16 384 octets UTF-8. Les recherches acceptent leurs enveloppes V1/V2 et les comparaisons leur enveloppe V1. Chaque adaptateur valide toujours la forme et le contenu des entrées.
- Dans un objet JSON bien formé de 65 536 octets au plus, toute déclaration numérique racine de version supérieure protège la valeur, même tardive, échappée ou masquée par un doublon. Les propriétés imbriquées et les chaînes ordinaires sont ignorées pour cette décision.
- Au-delà de 65 536 octets, la version est inconnue. Le lecteur protège les octets avant toute analyse JSON. Le statut interne existant `future` couvre les deux motifs de lecture seule. Pour les valeurs corrompues dans le budget, la réinitialisation explicite exige toujours les octets observés. Un remplacement externe valide permet la reprise.
- Les deux reproductions refusent désormais l’ajout et la réinitialisation. 47 tests Node réussis, zéro exclusion, pour les suites `demo-saved-searches`, `demo-saved-comparisons` et `demo-named-collection-preservation` après compilation avec `tsc -p tsconfig.test.json`. Les régressions couvrent aussi les bornes inclusives, les deux ordres des doublons et la relecture lors d’une réinitialisation.
- Lint, typecheck et build de `@auto-world/web` réussis. Deux vérifications Playwright Chromium réussies sur le build local de la démo désactivée, en 390 × 844 et 1 440 × 900. Dans Mes listes, une recherche hors budget et une comparaison à versions contradictoires affichent les deux avertissements en lecture seule. Les captures confirment leur lisibilité. Les assertions vérifient les octets intacts, l’absence de réinitialisation et de débordement horizontal.

## Déclarations de version arrondies par JavaScript

La première revue a reproduit un effacement avec `2.0000000000000001` dans une recherche et `1.0000000000000001` dans une comparaison. Le lecteur arrondissait le nombre à une version prise en charge. Il vérifie maintenant le littéral du membre racine. Un nombre exactement égal à la version prise en charge reste admissible, y compris en notation exponentielle. Une fraction strictement supérieure à la dernière version est protégée dans les deux ordres d’un doublon. Une fraction inférieure et non entière reste récupérable après confirmation explicite lorsque les octets sont inchangés.

Les deux régressions échouaient avant correction. Les 49 tests ciblés des collections nommées passent sur la révision corrigée. Une sonde indépendante du calcul flottant compare également le résultat avec des fractions d’entiers exacts sur 420 entrées autour des versions 1, 2 et 3, en écritures décimale et exponentielle.

## Assemblage et retour arrière

Pour assembler [#341](https://github.com/CleMeY15/auto-world/pull/341) (`97952a90`), le décodeur Favoris pourra appeler [readStoredEnvelope](../../apps/web/src/demo/stored-envelope.ts) avec `(source, 1, 8192, 8192)`, propager les résultats `future` et `corrupt`, puis appliquer au résultat `object` ses validations des identifiants et son contrôle de réencodage exact. Cela permet de retirer son classifieur privé en conservant son propre budget. La présente branche porte uniquement sur les deux collections nommées et leur libellé.

Aucune migration ni journalisation de valeurs locales. Pour retirer le correctif, révoquer son commit en conservant les clés du navigateur. L’ancien lecteur réintroduit le risque de suppression si une réinitialisation est confirmée sur les deux cas reproduits.

## Qualification sur main

Les quatre workflows du push de `df25ab37` ont réussi dès la première tentative. Les 49 tests ciblés incluent les huit régressions de préservation des recherches et comparaisons. Ils vérifient les limites UTF-8, les versions arrondies par JavaScript et le refus d’une réinitialisation après remplacement de la valeur par un autre onglet. [Journal des tests](https://github.com/CleMeY15/auto-world/actions/runs/46222919102/job/141221428463)

La CI compte 744 tests navigateur réussis et dix exclusions WebKit préexistantes. Le catalogue a validé 45 contrôles, le prototype persistant ses dix phases et l’outillage 99 tests sur chaque plateforme. [CI](https://github.com/CleMeY15/auto-world/actions/runs/46222919102) · [Catalogue](https://github.com/CleMeY15/auto-world/actions/runs/46222919085) · [Prototype persistant](https://github.com/CleMeY15/auto-world/actions/runs/46222919101) · [Outillage](https://github.com/CleMeY15/auto-world/actions/runs/46222919157)
