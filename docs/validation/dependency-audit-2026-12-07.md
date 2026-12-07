# Audit des dépendances — 7 décembre 2026

Voie légère, pilotage Claude Opus 5.5. Base `origin/main@c21a94fe`. Méthode identique à l'[audit du 2 décembre](dependency-audit-2026-12-02.md).

## Constat

`pnpm run audit:dependencies` échoue sur les PR 389, 390 et 391, ouvertes depuis `main@c21a94fe`, dont la dernière CI du 4 décembre était verte. L'alerte a été publiée entre-temps et passe par eslint, en dépendance de développement :

| Gravité | Paquet | Alerte | Corrigé à partir de |
| --- | --- | --- | --- |
| Basse | minimatch 11.0.9 | Clé de prototype contournant la pondération des clés du cache partagé ([GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w)) | 11.0.10 |

## Changement

- Overrides `minimatch` et `glob@14.0.6>minimatch` : `11.0.9` → `11.0.10`. Le graphe garde une seule version.
- `tests/project-glob-compatibility.test.mjs` attend 11.0.10 pour les résolutions par glob et typescript-estree.

## Contrôles

| Commande | Résultat |
| --- | --- |
| `pnpm install --lockfile-only` puis `pnpm install --frozen-lockfile` | OK ; diff du lockfile limité aux overrides et à l'entrée minimatch |
| `pnpm run audit:dependencies` | « No known vulnerabilities found » |
| `pnpm lint` | 16/16 tâches |
| `node --test tests/*.test.mjs` | 263/263 (262/263 avant la mise à jour de l’attente du test glob) |
| `node --test tests/minimatch-tooling-compatibility.test.mjs` | 5/5 |
| `pnpm typecheck` ; `pnpm test` | 27/27 puis 32/32 tâches |
| `pnpm secrets:check` | Réussi |

Retour arrière : revert du commit ; l'audit redevient bloquant tant que 11.0.9 reste résolu.
