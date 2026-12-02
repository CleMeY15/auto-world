# TASK-0210 — Catalogue membre indépendant de la source

P0, jalon M0, voie catalogue. Statut : **READY**, 2 décembre 2026. Voie complète : la tâche touche une source, un lecteur de données et un déploiement privé.
Pilotage : Claude Opus 5.5. Développement : Claude Opus 5.5 dans un worktree T3 dédié. Revue : GPT-6.2 Astra. Charte : [TEAM.md](../../TEAM.md).
Base : `origin/main` avec la révision du 2 décembre (PR 364). Branche : `feat/task-0210-source-agnostic-catalogue`.

## Résultat

Le catalogue membre (`/catalogue`) fonctionne avec n'importe quel jeu de données **déclaré et activé dans le registre canonique des sources**. Aujourd'hui, ce jeu est le corpus synthétique `src_sdk_synthetic`, clairement étiqueté comme fictif. Plus aucune ligne de code, requête, préfixe d'image ni libellé n'est propre à Leboncoin. Le site privé peut ainsi être republié sans exposer de données au droit non établi ([ADR-0043](../../docs/decisions/ADR-0043-leboncoin-stop-condition.md)).

## Périmètre

1. **Lecteur** : `services/private-catalog/` et `apps/web/src/catalogue/reader.ts` lisent un jeu de données nommé par configuration. Ils refusent de servir une source absente du registre canonique, désactivée ou sans droit d'affichage `consumer`. Les champs `source_label`, `source_url` et les références photo viennent du registre et de l'observation, pas de constantes.
2. **Données** : projection SQL et lecture du corpus synthétique déjà présent dans la base du prototype (`src_sdk_synthetic`), ou à défaut fixtures du dépôt. Les photos synthétiques sont des images locales du dépôt ou un état « pas de photo » soigné ; aucune URL tierce.
3. **Interface** : libellés « Source des annonces · … » et `aria-label` dérivés de la source. Une bannière discrète « Données de démonstration » apparaît lorsque la source est synthétique. La recherche, la fiche, les filtres, le tri, les favoris, les recherches enregistrées et le budget 0205 continuent de fonctionner.
4. **Retrait** : supprimer `connectors/leboncoin-spike/` et le code et les tests spécifiques à Leboncoin. Les tests qui utilisaient des fixtures Leboncoin passent sur des fixtures synthétiques équivalentes. `packages/source-registry/data/` ne garde aucun fichier Leboncoin activable.
5. **Exploitation** : mettre à jour `docs/operations/PRIVATE_CATALOG_RELEASE.md` (registre et admission attendus pour la source synthétique, procédure de republication, retour arrière). La publication sur le VPS est une étape distincte du pilotage, après fusion.

## Exclusions

Aucune nouvelle source réelle. Aucun portage des PR 361 à 363 dans cette tâche : il fait l'objet d'une tâche suivante sur ce socle, avec les corrections de la revue Astra du 2 décembre. Aucune purge de base sur le VPS.

## Acceptation

| Critère | Contrôle | Preuve |
| --- | --- | --- |
| Aucune trace Leboncoin | `git grep -i -E "leboncoin\|lbc"` hors documents historiques (`docs/validation`, `roadmap/history`, ADR-0043, audit) ne renvoie rien | Sortie de la commande dans la validation |
| Refus d'une source non admise | Tests : source absente, désactivée, sans droit `consumer` ou dont l'admission a expiré → réponse d'indisponibilité, aucune ligne servie | Tests Python et web |
| Parcours complet sur le synthétique | Recherche, filtres, tri, pagination, fiche, retour, favori, recherche enregistrée, budget : Chromium et WebKit, mobile et bureau | Suite navigateur existante, adaptée |
| Étiquetage | La bannière « Données de démonstration » est visible et annoncée ; aucune donnée synthétique ne se présente comme réelle | Captures 390 px et 1280 px, clair et sombre |
| États | Lecteur indisponible, résultat vide, photo absente, erreur réseau | Tests et captures |
| Non-régression | `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:ui`, tests Python du lecteur, `pnpm secrets:check` | Résultats consignés dans `docs/validation/TASK-0210.md` |

## Retour arrière

Revert de la PR. La republication du site suit la transaction existante, avec son retour arrière automatique. Les tables `aw_acquisition_trial` ne sont ni lues ni modifiées.
