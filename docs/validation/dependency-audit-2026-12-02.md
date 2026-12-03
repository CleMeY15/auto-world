# Audit des dépendances — 2 décembre 2026

Voie légère, pilotage Claude Opus 5.5. Base `origin/main@a015cf9c`.

## Constat

`pnpm run audit:dependencies` échoue désormais sur `main`, qui était vert à sa dernière CI, à cause d'alertes publiées après cette exécution. Toutes passent par eslint, en dépendance de développement :

| Gravité | Paquet | Alerte | Corrigé à partir de |
| --- | --- | --- | --- |
| Critique | cross-spawn 7.0.6 | GHSA : injection de commande sous Windows avec des fichiers batch | 7.1.0 |
| Élevée | minimatch 11.0.4 | Compilation quadratique des longs motifs génériques | 11.0.7 |
| Moyenne | minimatch 11.0.4 | `minimatch.escape()` imprécis (GHSA-c859-jr93-m5j4) | 11.0.8 |
| Moyenne | minimatch 11.0.4 | Cache global de motifs non borné (GHSA-hqmv-qgp3-jx75) | 11.0.8 |

## Changement

- `minimatch: 11.0.4` → `11.0.9`, la version déjà utilisée par `glob@14.0.6`. Tout le graphe résout désormais une seule version, et la dépendance transitive `@isaacs/nonrecursive-glob-match` disparaît.
- Ajout de `cross-spawn@7: 7.1.2`, la dernière version corrective de la ligne 7.1 (publiée le 29 novembre 2026).
- `tests/project-glob-compatibility.test.mjs` attend désormais 11.0.9 pour la résolution par typescript-estree.

La qualification d'origine ([minimatch-security-2026-11-04](minimatch-security-2026-11-04.md)) reste la référence de méthode. Ses tests de parité sont rejoués sans modification de leurs attentes fonctionnelles.

## Contrôles

| Commande | Résultat |
| --- | --- |
| `pnpm install` (lockfile régénéré) | OK ; diff limité aux overrides, minimatch, cross-spawn et la suppression de `@isaacs/nonrecursive-glob-match` |
| `pnpm run audit:dependencies` | « No known vulnerabilities found » |
| `node --test tests/minimatch-tooling-compatibility.test.mjs` | 5/5 |
| `pnpm lint` | OK |
| `node --test tests/*.test.mjs` | Mêmes 165 échecs que sur la base lancée sur ce VPS (absents de la CI GitHub de `main`, qui est verte) ; aucun nouvel échec après mise à jour de l'assertion de version |

## Retour arrière

Revert de la PR : l'audit échoue de nouveau, sans autre effet. Aucune dépendance de production n'est concernée.
