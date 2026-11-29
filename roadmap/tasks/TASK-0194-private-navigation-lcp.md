# TASK-0194 — Identifier le document mesuré sur le parcours clavier liste → fiche

Lot CI catalogue privé, base `origin/main@d5242e56`. Responsable du harnais web sur fixtures. Acceptée sur fixtures synthétiques à `bbf55995`. Le contrat de navigation de [TASK-0161](TASK-0161-member-result-navigation.md), la [session membre](../../docs/decisions/ADR-0038-private-catalogue-favorites.md) et les [budgets UX](../../docs/PRODUCT_UX.md) s’appliquent.

## Incident et critère d’acceptation

Sur `b816b31b`, le contrôle avant « Mes recherches » a expiré à 5 s avec un LCP à zéro. L’artefact 15289517113 contient déjà 14 PNG, dont la navigation mobile. Sur `661aea11`, le même scénario est passé parmi 45 inspections (artefact 15289637149, LCP mobile/bureau de 80/52 ms). L’attente ajoutée en `df5e9944` était déjà active. [Échec](https://github.com/CleMeY15/auto-world/actions/runs/46210040198/job/141181480225) · [Passage réussi](https://github.com/CleMeY15/auto-world/actions/runs/46210766603)

Le test doit identifier la fiche ouverte par Entrée et appliquer les deux budgets à ce document. Si Chromium ne rapporte aucun candidat, le journal doit permettre de situer les peintures, la visibilité et la première entrée utilisateur sur l’horloge de cette fiche. La cause du zéro hébergé reste indéterminée.

## Mesure et lecture du diagnostic

Après l’activation de la carte, le test vérifie l’URL exacte de la Citroën C3, échappements et fragment compris. Il garde une référence Playwright à l’échantillon de ce document. L’attente avant ouverture du menu et l’inspection après sa fermeture lisent cette référence dans la page courante. Le reçu associe le LCP et le CLS à son URL et à son `performance.timeOrigin`. Le scénario poursuit la lecture de session, la navigation, la vérification des appels au lecteur et le retour exact avec focus. [Parcours](../../apps/web/test/private-result-navigation.mjs) · [Inspection](../../apps/web/test/private-catalog-browser.mjs)

Si l’attente échoue, lire dans `matrix.log` la ligne `Result navigation LCP before Mes recherches`. Comparer les URL attendue, courante et de navigation. Comparer ensuite les temps de visibilité, FP/FCP et premier input, tous relatifs au document diagnostiqué. Un tableau `bufferedLcp` vide indique qu’au moment du diagnostic Chromium ne restitue aucun candidat LCP à un nouvel observateur. Une entrée positive dans ce tableau avec un échantillon resté à zéro orienterait l’enquête vers l’observateur du harnais et la chronologie de sa livraison. Le constat à l’expiration et l’erreur Playwright sont conservés ensemble.

## Preuves sur fixtures

Sonde loopback, Chromium 156.0.8078.4. Une liste HTML mène par Entrée à un titre dont une feuille CSS retarde le premier rendu. Une fois la fiche engagée, la sonde libère la feuille après l’action indiquée. Les trois documents étaient visibles.

| Action | Premier input observé | FCP | Candidats LCP en mémoire |
| --- | --- | --- | --- |
| Pression normale sur la liste | Aucun | 24 ms | 24 ms |
| Relâchement d’Entrée dans la fiche avant rendu | Aucun | 20 ms | 20 ms |
| Même relâchement puis pression de Maj dans la fiche avant rendu | keydown à 13,2 ms | 24 ms | Aucun |

Sur le vrai scénario de fixture, une sonde temporaire a retenu les CSS de la fiche pendant la navigation. Le témoin avec libération au commit passe aux deux tailles. En envoyant Maj au commit avant de libérer les CSS, le contrôle mobile sort à 1 après 5 s. Le document est complet et visible depuis son origine, FP et FCP valent 88 ms, le LCP vaut zéro et les tableaux de candidats et de premier input sont vides. L’absence d’entrée de timing ne suffit donc pas à exclure une touche envoyée. Ces manipulations caractérisent le diagnostic local. Le scénario livré utilise la pression d’Entrée ordinaire. [Diagnostic de l’échec provoqué](../../docs/validation/artifacts/TASK-0194/controlled-input-failure.json)

Sur Node 22.23.2 et pnpm 10.15.0, installation figée, build privé et dépendances, lint web, typecheck et 160 tests unitaires web réussis. Après build privé, `NEXT_PUBLIC_PRIVATE_WEB=1 node apps/web/test/private-catalog-browser.mjs --result-navigation` passe à 390 × 844 et 1280 × 900, y compris axe, contrôle de débordement et repli HTML mobile. LCP 80 et 84 ms, CLS 0,03232 et 0, dans les budgets stricts du harnais (0 < LCP < 2 500 ms et CLS ≤ 0,1).

## Attribution après contre-revue

La première révision vérifiait l’adresse visible. Une transition simulée avec `history.pushState` pouvait afficher cette adresse et le texte de la fiche tout en conservant le document et le LCP de la liste. Le parcours mémorise maintenant le `timeOrigin` de la liste avant Entrée. À la capture de l’échantillon, il exige une autre origine temporelle et une entrée de navigation dont l’URL correspond à la requête exacte de la fiche. L’assertion d’adresse visible vérifie aussi le fragment.

Une sonde Chromium a affiché la bonne adresse et « Annonce 1 sur 2 » dans le document d’origine. Le harnais a refusé son LCP de 36 ms. Après navigation réelle sur la fixture privée, les deux inspections passent avec un LCP de 168 ms sur mobile et 80 ms sur bureau, et un CLS respectif de 0,03255 et 0. [Reçu des mesures après correction](../../docs/validation/artifacts/TASK-0194/checks.json)

## Reprise

Un revert du commit du lot rétablit la collecte précédente. Le changement porte sur les tests et leurs preuves synthétiques. Aucune migration. La matrice hébergée et la décision d’intégration restent au coordinateur.

## Qualification sur main

Les quatre workflows du push ont réussi à la première tentative. Parmi les 45 inspections, la navigation vers la fiche a réussi sous Chromium et WebKit aux formats mobile et bureau. Le reçu Chromium rattache les échantillons à la fiche 300 ouverte au clavier et donne un LCP de 100 ms sur mobile et de 76 ms sur bureau, avec un CLS nul dans les deux cas. La CI compte 744 tests navigateur réussis et dix exclusions WebKit. [Reçu du catalogue](https://github.com/CleMeY15/auto-world/actions/runs/46229313531/artifacts/15297087658) · [CI](https://github.com/CleMeY15/auto-world/actions/runs/46229313529) · [Bilan des quatre workflows](https://github.com/CleMeY15/auto-world/pull/340)
