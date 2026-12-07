# TASK-0218 — Préciser les suggestions de l’analyseur

## Brief et ressources

Prête pour revue indépendante, voie légère, base `c21a94fe`, branche `fix/task-0218-analyser-followups`. Dépendance acceptée en [PR 366](https://github.com/CleMeY15/auto-world/pull/366). Le mandat couvre les trois constats de la [sixième revue](../../docs/validation/TASK-0209.md#sixième-revue-et-décision-du-propriétaire). Développement et preuves par GPT-6.2 Astra, Codex direct VPS, effort élevé. Pilotage selon le brief reçu (modèle effectif du pilote inconnu), revue prévue par Gemini 4 Carbon. Un checkout, un auteur, contrôles en série, port navigateur 32189. Réévaluer le diagnostic après deux échecs identiques.

## Acceptation et plan

1. Mesurer les corpus synthétiques puis reproduire la perte de provenance, la question trompeuse et le cas anglais de boîte manuelle.
2. Conserver l’intitulé du bloc, dériver le pluriel des valeurs distinctes et reconnaître la boîte dans une description technique. Vérifier les mentions de documentation et la stabilité des déclarations.
3. Vérifier le parcours coller → analyser → lire les suggestions et les questions, au clavier, en clair et sombre à 390 et 1280 px. Les états de saisie et de stockage utilisent les parcours existants.

## Contrôles et livraison

Installation figée, lint, types, tests, build, Playwright de l’analyseur et secrets, en série. Résultats et mesures dans la [validation](../../docs/validation/TASK-0218.md). Risque local de faux rattachement ; politique de prix figée. Traitement local, aucun service ni migration. Retour arrière par réversion du changement. Le pilote organise la revue et décide de l’acceptation.

La [reprise après la revue 1 de Gemini 4 Carbon](../../docs/validation/TASK-0218.md#revue-1-carbon-et-corrections) couvre les frontières d’intitulé, les vrais et faux positifs de boîte manuelle, les montants distincts et les accords au singulier. Revue 2 à organiser par le pilote. Les mesures comparent chaque déclaration à la tête précédente de la PR.
