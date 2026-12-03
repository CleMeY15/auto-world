# TASK-0212 — catalogue Le Parking et collecte segmentée

Statut proposé en revue, dépendance TASK-0211 (PR #371). Développement GPT-6.2
Astra via Codex direct VPS, pilotage Claude Opus 5.5. Le lecteur AutoFind.tech
doit pouvoir présenter provenance, photo et spécifications depuis catalogue.
Périmètre limité au connecteur privé, contrat ADR-0045. Livrables et acceptation
sont la migration 001 → 002 réversible, le réenrichissement des observations
sans consommation de quota, les filtres publics vérifiés et la reprise mensuelle
par segment sous budget. Valider sur fixtures synthétiques, PostgreSQL jetable,
archives privées en lecture et qualification HTTP bornée. La mise en base et le
premier lot appartiennent au pilote après revue.

## Revues

| Tour | Révision | Relecteur effectif | Verdict |
|---|---|---|---|
| 1 | `3e4e2cb4` | Gemini 4 Carbon via Antigravity | CHANGES_REQUESTED : B-1, I-1, I-2, M-1 à M-3 |
| 2 | `c5855453` | Claude Opus 5.5 via Claude Code, en repli car le quota Antigravity était épuisé | APPROVE ; N-1 (important, non bloquant) et N-2 (mineur) |
| 3 | `57c5a4dd` | GPT-6.2 Astra via Codex direct VPS, parce que le correctif N-1/N-2 a été écrit par le pilote Claude | APPROVE |

Développement : GPT-6.2 Astra via Codex direct VPS. Correctif N-1/N-2 : Claude Opus 5.5 (pilote).

Défaut mineur restant, soumis au propriétaire après le dernier tour de revue autorisé : si `nb_results` vaut le nombre JSON `1e309`, `segments.context()` lève `OverflowError`. Le run se termine alors en `interrupted` au lieu de `unrecognized_page`, et la page n'est pas persistée. Aucune écriture d'annonce n'a lieu. Le 3 décembre 2026, le propriétaire a demandé de le corriger sans nouvelle revue. `OverflowError` est maintenant intercepté, avec un sous-test `nb_results overflow`. Ce correctif n'a pas été relu par un relecteur indépendant.
