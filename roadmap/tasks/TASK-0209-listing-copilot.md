# TASK-0209 — Analyser une annonce apportée par l'acheteur

P1, jalon **M1** « Analyser n'importe quelle annonce », voie produit. Statut : **EN REVUE** — première proposition complète sur `feat/task-0209-listing-copilot`, preuves dans [la validation](../../docs/validation/TASK-0209.md) ; revue Astra et CI attendues, non acceptée. 2 décembre 2026.
Pilotage : Claude Opus 5.5. Développement : Claude Opus 5.5 dans un worktree T3 dédié. Revue : GPT-6.2 Astra. Rédaction des libellés : Gemini 4 Neon. Charte : [TEAM.md](../../TEAM.md).
Base : `origin/main` après fusion de la révision du 2 décembre. Branche : `feat/task-0209-listing-copilot`.

## Résultat utilisateur

Un acheteur a trouvé une voiture sur n'importe quel site. Il colle le texte de l'annonce dans Auto World. En moins d'une seconde, il obtient une **fiche d'analyse** : ce que l'annonce déclare, ce qu'elle ne dit pas, les incohérences à vérifier, les questions à poser au vendeur et les documents à demander. Il peut ajouter cette annonce à sa comparaison.

C'est la première fonctionnalité dont la valeur ne dépend pas d'un inventaire collecté : elle fonctionne dès le premier jour, sur toutes les annonces, dans tous les pays, sans accéder au site d'origine.

## Parcours V1

1. Entrée « Analyser une annonce » depuis l'accueil et depuis l'état vide de la recherche.
2. Zone de texte unique (coller), lien source facultatif conservé tel quel et **jamais récupéré par le serveur**.
3. Fiche d'analyse en quatre blocs, dans cet ordre :
   - **Déclaré** : marque, modèle, année ou date de mise en circulation, kilométrage, prix et devise, énergie, boîte, puissance (kW/ch), carrosserie, pays/code postal si présents. Chaque valeur porte la mention « déclaré par l'annonce » et l'extrait de texte qui la justifie.
   - **Non précisé** : les champs utiles à la décision absents de l'annonce.
   - **À vérifier** : incohérences calculées de façon déterministe (kilométrage annuel moyen hors bornes, année hors plage de la taxonomie pour le modèle, puissance incompatible entre kW et ch, prix absent ou ambigu, plusieurs valeurs contradictoires dans le texte). Formulation neutre et non accusatoire.
   - **À demander** : questions et pièces (contrôle technique, factures, certificat de situation administrative via le [guide HistoVec existant](TASK-0115-official-history-guide.md), double des clés, etc.), générées par règles à partir des blocs précédents.
4. Actions : corriger une valeur extraite, ajouter à la comparaison (la valeur corrigée est celle comparée), copier la liste de questions. Le budget préparatoire [0205](TASK-0205-decision-budget.md) est rattaché au catalogue privé, gelé par ADR-0043 : il n'est pas relié en V1.

## Périmètre

- Analyseur **déterministe** dans un paquet partagé `packages/listing-parser` : normalisation Unicode, nombres et séparateurs FR/DE/EN, unités km/miles, kW/ch, devises EUR/CHF/GBP/KRW/USD, dates, résolution marque/modèle via [`vehicle-taxonomy`](../../packages/vehicle-taxonomy). Français et allemand en V1, anglais si le coût est marginal.
- Route web `/analyser` réutilisant le design system ; persistance V1 limitée au stockage local du navigateur (comparaison de trois annonces au plus). La bibliothèque membre entre appareils relève du jalon M3.
- Corpus d'évaluation : au moins 60 annonces **rédigées pour le corpus** (aucune copie d'annonce réelle), annotées champ par champ, incluant pièges (prix barré, « 150 000 km » dans une phrase sur un autre véhicule, « ch » vs « CV fiscaux », dates ambiguës, texte promotionnel, tentative d'instruction à une IA).

## Exclusions

- Aucune récupération de page, aucun appel au site source, aucun stockage partagé ou indexation des textes collés dans la recherche commune.
- Aucun LLM en V1. Un repli LLM éventuel fera l'objet d'un ADR et d'une tâche distincte, avec sortie limitée au schéma, marquée « inférée » et jamais autoritaire.
- Aucune estimation de prix marché, aucun score de confiance, aucun calcul fiscal.

## Acceptation

| Critère | Contrôle | Preuve |
| --- | --- | --- |
| Précision d'extraction | Corpus annoté : précision ≥ 0,95 par champ extrait ; un champ incertain est laissé « non précisé » plutôt que deviné | Rapport du script d'évaluation, versionné |
| Zéro invention | Aucun champ rempli sans extrait justificatif ; test de propriété sur textes aléatoires | Tests unitaires |
| Texte hostile | Le texte collé est échappé à l'affichage ; les phrases d'instruction n'ont aucun effet ; taille bornée (20 000 caractères) | Tests unitaires et navigateur |
| Performance | Analyse < 50 ms p95 côté client sur le corpus, sans blocage du fil principal perceptible | Mesure consignée |
| États UI | Vide, saisie, analyse, résultat partiel, aucun champ reconnu, texte trop long, hors ligne (l'analyse fonctionne hors ligne), erreur de stockage | Captures mobile 390 px et bureau 1280 px, clair/sombre, texte 200 % |
| Accessibilité | Clavier complet, annonces vocales du résultat, contrastes AA | Tests navigateur existants étendus |
| Comparaison | Une annonce analysée apparaît dans la comparaison avec la mention de sa provenance « apportée par vous » ; une valeur corrigée, avant ou après l'ajout, est celle transmise à la comparaison | Tests navigateur et unitaire |

## Commandes et gates

`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm test:ui` pour `@auto-world/web` et le nouveau paquet, `pnpm secrets:check`. Une revue Astra de la révision exacte avant fusion.

## Exploitation et retour arrière

Pas de service, de base ni de donnée serveur nouveaux. Drapeau d'affichage de la route. Retour arrière : revert de la PR ; les fiches locales deviennent inaccessibles sans perte d'autres données.
