# TASK-0209 — Analyser une annonce apportée par l'acheteur

P1, jalon **M1** « Analyser n'importe quelle annonce », voie produit. Statut : **ACCEPTÉ PAR LE PROPRIÉTAIRE** le 2 décembre 2026, après six tours de revue, avec un risque résiduel documenté sur le prix (voir [la validation](../../docs/validation/TASK-0209.md#décision-du-propriétaire-après-la-sixième-revue)).
Pilotage : Claude Opus 5.5. Développement : GPT-6.2 Sol (effort élevé) pour les troisième à cinquième passes, dans un worktree T3 dédié. Revue : GPT-6.2 Astra. Rédaction des libellés : Gemini 4 Neon. Charte : [TEAM.md](../../TEAM.md).
Base : `origin/main` après fusion de la révision du 2 décembre. Branche : `feat/task-0209-listing-copilot`.

## Résultat utilisateur

Un acheteur a trouvé une voiture sur n'importe quel site. Il colle le texte de l'annonce dans Auto World. En moins d'une seconde, il obtient une **fiche d'analyse** : ce que l'annonce déclare, ce qu'elle ne dit pas, les incohérences à vérifier, les questions à poser au vendeur et les documents à demander. Il peut ajouter cette annonce à sa comparaison.

C'est la première fonctionnalité dont la valeur ne dépend pas d'un inventaire collecté : elle fonctionne dès le premier jour, sur toutes les annonces, dans tous les pays, sans accéder au site d'origine.

## Parcours V1

1. Entrée « Analyser une annonce » depuis l'accueil et depuis l'état vide de la recherche.
2. Zone de texte unique (coller), lien source facultatif conservé tel quel et **jamais récupéré par le serveur**.
3. Fiche d’analyse en cinq blocs, dans cet ordre :
   - **Déclaré** présente les valeurs rattachées au véhicule vendu par un libellé de champ ou un titre court, distinct de la description. Pour la marque et le modèle, une phrase de vente à la première personne suffit lorsqu’elle vise un véhicule unique. Le rattachement tient compte de la phrase entière et de l’intitulé du bloc. Chaque valeur conserve un extrait de la phrase, avec la valeur repérée mise en évidence.
   - **À confirmer** présente les autres valeurs candidates, avec leur extrait et la raison du doute. L’acheteur confirme ou ignore chaque suggestion en un geste. Une valeur confirmée porte la mention « Confirmé par vous ».
   - **Non précisé** présente les champs sans valeur ni suggestion en attente.
   - **À vérifier** : incohérences calculées de façon déterministe (kilométrage annuel moyen hors bornes, année hors plage de la taxonomie pour le modèle, puissance incompatible entre kW et ch, prix absent ou ambigu, valeurs attribuables contradictoires dans le texte). Les suggestions en attente restent hors de ces contrôles. Formulation neutre et non accusatoire.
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
| Précision déclarée | Précision ≥ 0,95 par champ déclaré sur le corpus du dépôt et sur les annonces ordinaires de chaque revue. Zéro prix déclaré faux dans chaque sous-ensemble, pièges compris. Publier séparément les précisions et couvertures des cinq revues, avant et après ajout des suggestions correctes. | [Rapport versionné](../../packages/listing-parser/corpus/REPORT.md) |
| Rattachement | Une annonce sur une seule ligne ne bénéficie jamais de la règle du titre. Les valeurs restreintes par la phrase, par un intitulé de bloc ou par une précision sur l’objet vendu restent à confirmer. Les libellés sous un intitulé terminé par deux-points exigent un titre du véhicule ou un intitulé descriptif autorisé. Un prix exige aussi une suite de montant autorisée et l’absence de signal de vente contradictoire. | Tests FR, DE et EN, jeux des trois revues |
| Confirmation | Une suggestion n’entre dans la comparaison ou les contrôles qu’après confirmation. L’acheteur peut confirmer ou ignorer au clavier. Une fiche enregistrée conserve ses choix après rechargement. | Tests unitaires et navigateur |
| Zéro invention | Aucun champ rempli sans extrait justificatif ; test de propriété sur textes aléatoires | Tests unitaires |
| Texte hostile | Le texte collé est échappé à l'affichage ; les phrases d'instruction n'ont aucun effet ; taille bornée (20 000 caractères) | Tests unitaires et navigateur |
| Performance | Analyse < 50 ms p95 côté client sur le corpus, sans blocage du fil principal perceptible | Mesure consignée |
| États UI | Vide, saisie, analyse, résultat partiel, aucun champ reconnu, texte trop long, hors ligne (l'analyse fonctionne hors ligne), erreur de stockage | Captures mobile 390 px et bureau 1280 px, clair/sombre, texte 200 % |
| Accessibilité | Clavier complet, annonces vocales du résultat, contrastes AA | Tests navigateur existants étendus |
| Comparaison | La provenance reste visible. Deux corrections de champs distincts dans des onglets différents sont conservées sous Web Locks. Un retrait enregistré, un retrait limité à la session et un échec avec enveloppe illisible ont des annonces distinctes. Un résultat asynchrone tardif ne déplace ni le focus ni l’annonce vocale d’une fiche ouverte depuis. | Tests unitaires et navigateur |

La troisième revue a trouvé 19 valeurs fausses sur 91 extractions malgré deux passes de correction. Le seuil de rattachement traite la cause commune et le bloc de confirmation préserve la possibilité de retrouver les informations plausibles.

La quatrième revue a montré que les 17 erreurs déclarées provenaient de pièges de portée. Les formulations adversariales peuvent toujours introduire un nouveau piège. Le seuil par champ est donc évalué sur les annonces réalistes. Les pièges sont publiés à part et tout prix déclaré faux y reste bloquant.

## Commandes et gates

`pnpm lint`, `pnpm typecheck`, tests de `@auto-world/listing-parser`, build des dépendances de `@auto-world/web`, tests web, Playwright Chromium et WebKit (`playwright.analyser.config.ts`), `pnpm build` et `node scripts/check-secrets.mjs`. Une revue Astra de la révision exacte avant fusion.

## Exploitation et retour arrière

Pas de service, de base ni de donnée serveur nouveaux. Drapeau d'affichage de la route. Un retour à la version précédente conserve les données locales. La version précédente sait reconnaître une enveloppe plus récente et la préserve. Après retrait complet de la route, les fiches redeviennent accessibles au rétablissement de celle-ci.
