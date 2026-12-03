# TASK-0173 — Réduire l’attente du check quality

P1, voie outillage demandée par le responsable. Branche `t3/parallel-playwright-ci`, base `0b5c81ca` (PR305 intégrée). Exécutant Codex, GPT-6.2-astra, effort ultra. La CI navigateur parallèle de TASK-0173 est acceptée sur `main@cbef4a4e`, arbre `edde7ef5`. Les trois workflows du push ont réussi au premier essai. La CI a pris 17 min 38 s du premier job au dernier, pour 27 min 28 s de temps cumulé. Son inventaire est identique à celui de la source avec 710 tests réussis, dix exclusions, aucun nouvel essai et 1 405 fichiers bruts. Le prototype persistant a réussi ses dix phases. [Rapport navigateur](https://github.com/CleMeY15/auto-world/actions/runs/46193829135/artifacts/15283810692) · [Prototype persistant](https://github.com/CleMeY15/auto-world/actions/runs/46193829163/artifacts/15282034791).

## Résultat attendu

Exécuter Chromium et WebKit simultanément sur deux runners GitHub Ubuntu 24.04 ordinaires. Garder un worker par projet, la sélection complète des scénarios et le retry CI qui rend un flaky bloquant. Exécuter une fois lint, types, tests, build, secrets et audit. Le check requis `quality` doit rendre le verdict pour le lot entier et publier la preuve consultable pendant 14 jours.

## Plan et périmètre

1. Partir de la CI et des scripts Playwright de la base. Comparer le pilote au push CI 46186617393. La PR315 donne seulement un point de contexte.
2. Transmettre les sorties du build unique aux runners isolés. Collecter les résultats bruts et les deux rapports blob même après échec de test. Générer un HTML unique avec le reporter de la version verrouillée.
3. Adapter les contrats du workspace et du miroir apt. Vérifier la découverte par identifiant, la conservation des captures et le chemin de panne avec une petite fixture.
4. Ouvrir un brouillon. Le coordinateur compare l’unique CI normale, examine la preuve et arbitre le gain de temps au regard des minutes supplémentaires. Budget financier inconnu.

Les contrats portent sur `.github/workflows/ci.yml`, `apps/web/playwright.config.ts` et l’artefact `web-foundation-evidence`. Les serveurs Next et API de démo gardent leurs ports loopback sur chaque VM. Le changement porte sur la CI du prototype synthétique. Aucun parcours utilisateur à revoir. Retour arrière par revert du lot. [Recette et preuve locale](../../docs/validation/TASK-0173.md).
