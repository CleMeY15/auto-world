# TASK-0224 — Carte grise au 1er janvier 2027

## Brief / Definition of Ready

- P1, [M2](../../ROADMAP.md), [voie complète](../../docs/DEVELOPMENT_WORKFLOW.md) pour règle fiscale. Étape A livrée dans la PR 409 et approuvée en revue le 14 décembre 2026 ; acceptation du propriétaire attendue. **Étape B NOT_READY** jusqu’à acceptation explicite de A.
- L’acheteur choisit la date du titre. Il doit pouvoir distinguer chaque montant justifié d’un poste inconnu pour une mutation française ou un import Allemagne → France. Aucun total si un poste requis manque.
- Dépendances intégrées selon la [passation du 14 décembre](../CURRENT.md) — [0210](TASK-0210-registration-cost-engine.md) et [0219](TASK-0219-import-de-fr-cost.md). Appliquer [ADR-0019](../../docs/decisions/ADR-0019-fiscal-rule-versioning-readiness.md), [ADR-0044](../../docs/decisions/ADR-0044-registration-cost-engine.md) et [ADR-0048](../../docs/decisions/ADR-0048-import-de-fr-cost.md).
- Pilote responsable Claude Opus 5.5, effort non observé. Développement documentaire GPT-6.3 Astra, Codex direct VPS, effort élevé. Revue fiscale indépendante : Claude Opus 5.5 en dernier recours selon [TEAM](../../TEAM.md), Gemini 4 Carbon et Neon étant bloqués par le quota ; verdict APPROUVÉ sur `dbca9cc0` le 14 décembre 2026, avec 8 sources revérifiées sur pièce. Aucune sous-délégation dans ce lot.
- Worktree T3 dédié, branche `t3/registration-tariffs-2027-sourcing` sur `origin/main@f02f48592ecb949a732a21eb642bd4841d36d87b`. Un auteur, quatre documents, aucun port. Budget inconnu, changer de piste après deux échecs identiques sans information nouvelle.

## Acceptation et vérification

| Critère observable | Contrôle | Preuve |
| --- | --- | --- |
| 13 régions, énergie et deux composantes franciliennes | Acte ou maintien exprès, extrait, publication, caractère exécutoire, effet, consultation ou lacune datée et reconsultation | [Sources](../../docs/fiscal/registration-fr-sources.md) |
| Y1, Y4, Y5, exonérations et malus | Confronter les textes publiés et la navette. Isoler les dispositions en attente | Même dossier et [malus](../../docs/fiscal/import-de-fr/malus.md) |
| Transition de millésime | Au moins trois paires veille/jour, postes autonomes, abstention et rejeu | [Cas](../../docs/fiscal/registration-fr-reference-cases.md) |

## Plan d’exécution et contrôles

1. A — Lire les seules sources officielles autorisées en HTTP public, vérifier les fenêtres, dater les lacunes et les cas. Consigner statuts HTTP, liens relatifs, `git diff --cached --check` puis `pnpm secrets:check` dans la [validation](../../docs/validation/TASK-0224.md). Aucun code, changement UI, déploiement, push ou PR. Les tests applicatifs et visuels ne concernent pas cette étape.
2. Le pilote fait relire les preuves et les cas, puis soumet au propriétaire le périmètre exact accepté et les abstentions. Une recherche infructueuse ne vaut pas maintien. Suivre la [DoD](../../docs/DEFINITION_OF_DONE.md) et distinguer contrôles locaux, source et main.
3. B — Après accord seulement, publier un nouveau jeu immuable pour les seules fenêtres admises. Tester limites inclusives, âge, énergie, arrondi, conflit, péremption à 12 mois, absence de total, non-régression import et rejeu. Prévoir lint, types, tests, build, contrôles des consommateurs et revue indépendante.

## Exploitation et livraison

A ne change ni données, ni journaux, ni calcul. Retour arrière par revert documentaire. En B, tracer publication, poste et motif sans données personnelles. Restaurer une publication antérieure uniquement si encore applicable, sinon suspendre le poste. Le pilote conserve la décision et les preuves de livraison.
