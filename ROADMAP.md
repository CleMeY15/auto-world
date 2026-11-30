# ROADMAP MASTER — Auto World Search

[TASK-0203 — Présenter l’archive complète du catalogue à la revue avant construction](roadmap/tasks/TASK-0203-archive-catalogue.md) est en validation.

Le 30 novembre, la répétition du catalogue membre à `c1602aab` a vérifié les favoris en session, le retrait d’un lot fictif et la restauration. Le site sert toujours `815934c0`. [État de la publication](docs/validation/catalogue-c1602aab.md).

Lot P1 accepté sur le prototype synthétique à `18f6ccd8` : [TASK-0198 — préserver les favoris modifiés pendant une confirmation](roadmap/tasks/TASK-0198-confirmation-favoris.md). Les quatre workflows du push ont réussi dès la première tentative, avec 782 tests navigateur réussis et dix exclusions WebKit. [Checkpoint de livraison](https://github.com/CleMeY15/auto-world/pull/345#issuecomment-7260596561).

Livraison documentaire acceptée sur `main@d7bec8ec` : [TASK-0199 — essayer le parcours persistant](roadmap/tasks/TASK-0199-recette-prototype.md). La [recette utilisateur](docs/RECETTE_PROTOTYPE_V1.md) est disponible. L’essai utilisateur attend un accès à la révision du prototype qui accompagne le guide. [Checkpoint de livraison](https://github.com/CleMeY15/auto-world/pull/347#issuecomment-7261533295).

[TASK-0202 — Filtrer les annonces avec photos](roadmap/tasks/TASK-0202-filtre-photos.md) est en qualification sur fixtures après une réponse HTTP 503 du lecteur pendant le contrôle du catalogue membre. [Vérification du lecteur](docs/validation/TASK-0202.md).

## Partage du catalogue membre et validation sur fixtures

La priorité de la voie synthétique est [TASK-0200 — ouvrir la recette depuis son appareil](roadmap/tasks/TASK-0200-recette-privee.md). La préparation du web et de son routage privé est intégrée sur `main@7f41d064`. L’installation du backend de recette, le contrôle sur le domaine puis l’essai utilisateur restent ouverts. [Validation du paquet web](docs/validation/TASK-0200.md#paquet-web-préparé-sur-le-vps).

[TASK-0201](roadmap/tasks/TASK-0201-api-profil-web.md) est acceptée sur `main@9fd6a25e` pour le prototype isolé. Le lanceur retrouve les 1 000 annonces après redémarrage avec le port du frontal déjà occupé. [Acceptation de PR351](https://github.com/CleMeY15/auto-world/pull/351#issuecomment-7263710249).

TASK-0152 est acceptée sur fixtures sur main `7c7874e9a595665a7455f02837841ff89c022c61` selon le [checkpoint final de PR298](https://github.com/CleMeY15/auto-world/pull/298). Les quatre jobs du push ont réussi au premier essai, avec 706 parcours navigateur réussis et dix exclusions existantes. La recette hébergée reste en attente.

Les branches suivantes prolongent ce checkpoint. Le coordinateur conserve la file des fusions et vérifie les résultats de chaque push sur main.

| Lot | Parcours ou responsabilité | Branche de livraison |
| --- | --- | --- |
| [TASK-0153](roadmap/tasks/TASK-0153-member-search-link.md) | Partager une recherche appliquée | [PR 300](https://github.com/CleMeY15/auto-world/pull/300) |
| TASK-0154 | Partager une fiche membre | [PR 301](https://github.com/CleMeY15/auto-world/pull/301) |
| [TASK-0155](roadmap/tasks/TASK-0155-private-catalog-ci.md) | Tester le catalogue privé dans la CI | [PR 299](https://github.com/CleMeY15/auto-world/pull/299) |
| TASK-0156 | Lire le tri avec le texte agrandi à 200 % | [PR 303](https://github.com/CleMeY15/auto-world/pull/303) |
| TASK-0157 | Parcourir les photos au toucher ou au clavier | [PR 302](https://github.com/CleMeY15/auto-world/pull/302) |
| TASK-0158 | Imprimer le dossier Allemagne → France | [PR 304](https://github.com/CleMeY15/auto-world/pull/304) |
| TASK-0159 | Retrouver les recherches enregistrées dans la session membre | [PR 305](https://github.com/CleMeY15/auto-world/pull/305) |
| TASK-0160 | Comparer deux ou trois annonces depuis les favoris | [PR 306](https://github.com/CleMeY15/auto-world/pull/306) |
| TASK-0161 | Parcourir les fiches de la page de résultats | [PR 307](https://github.com/CleMeY15/auto-world/pull/307) |
| TASK-0162 | Consulter l’activité d’ingestion synthétique | [PR 308](https://github.com/CleMeY15/auto-world/pull/308) |
| TASK-0163 | Lire la révision publiée par la recherche | [PR 309](https://github.com/CleMeY15/auto-world/pull/309) |
| TASK-0164 | Préciser le diagnostic S3 de la restauration | [PR 310](https://github.com/CleMeY15/auto-world/pull/310) |
| TASK-0165 | Filtrer par dates UTC les observations d’un véhicule de démonstration | [PR 311](https://github.com/CleMeY15/auto-world/pull/311) |
| TASK-0166 | Parcourir les rapports d’exemple d’une même annonce | [PR 312](https://github.com/CleMeY15/auto-world/pull/312) |
| TASK-0167 | Lire l’écart entre les prix observés de la comparaison de démonstration | [PR 313](https://github.com/CleMeY15/auto-world/pull/313) |
| TASK-0168 | Réessayer la lecture d’un favori de démonstration en erreur | [PR 314](https://github.com/CleMeY15/auto-world/pull/314) |
| TASK-0169 | Revenir à la carte du favori depuis sa fiche de démonstration | [PR 315](https://github.com/CleMeY15/auto-world/pull/315) · acceptée sur le prototype à `a0e453ef` |
| TASK-0170 | Changer de marque ou la retirer dans les filtres du catalogue sans JavaScript | [PR 316](https://github.com/CleMeY15/auto-world/pull/316) · acceptée sur fixtures à `7c676ffb`, quatre workflows du push réussis · [reçu du catalogue](https://github.com/CleMeY15/auto-world/actions/runs/46234350890/artifacts/15298339827) |
| TASK-0171 | Retrouver une annonce par mots dans un ordre naturel | [PR 317](https://github.com/CleMeY15/auto-world/pull/317) · acceptée sur fixtures à `72e9c9e6`, cinq workflows du push réussis · [contrat PostgreSQL](https://github.com/CleMeY15/auto-world/actions/runs/46237105359/job/141265458173) · [reçu du catalogue](https://github.com/CleMeY15/auto-world/actions/runs/46237105435/artifacts/15300144321) |
| TASK-0172 | Accéder au guide d’historique depuis une fiche membre | [PR 318](https://github.com/CleMeY15/auto-world/pull/318) · acceptée sur fixtures à `38c5b3fa`, quatre workflows du push réussis · [CI du guide](https://github.com/CleMeY15/auto-world/actions/runs/46240442118) · [parcours depuis la fiche](https://github.com/CleMeY15/auto-world/blob/38c5b3fab0ba6227d13a9fd992cc8c1c5a44706a/docs/validation/TASK-0172.md#après-la-fusion-de-la-recherche-par-mots) |
| TASK-0173 | Mesurer le délai et le coût de Chromium et WebKit exécutés en parallèle dans la CI | [PR 319](https://github.com/CleMeY15/auto-world/pull/319) |
| TASK-0174 | Repérer un passage sous le budget choisi pour un favori de démonstration | [PR 320](https://github.com/CleMeY15/auto-world/pull/320) · acceptée sur fixtures à `7124ce2f`, six workflows du push réussis · [veille et réessai sur Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46243968541/job/141289013955) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46243968541/job/141289013925) |
| TASK-0175 | Calculer la mise plafond d’un lot d’enchères fictif, frais compris | [PR 321](https://github.com/CleMeY15/auto-world/pull/321) · acceptée sur le prototype synthétique à `489305f5`, cinq workflows du push réussis · [calculateur sur Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46247695495/job/141300238926) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46247695495/job/141300238910) |
| TASK-0176 | Partager une comparaison pour la relire avec la session du destinataire | [PR 322](https://github.com/CleMeY15/auto-world/pull/322) · acceptée sur fixtures à `11bdcc65`, quatre workflows du push réussis · [reçu du partage](https://github.com/CleMeY15/auto-world/actions/runs/46230900668/artifacts/15298395611) |
| TASK-0177 | Comparer la marque, le modèle et l’année de deux déclarations synthétiques | [PR 323](https://github.com/CleMeY15/auto-world/pull/323) · acceptée sur le prototype synthétique à `8054484d`, quatre workflows du push réussis · [comparaison sur Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46251348569/job/141311780768) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46251348569/job/141311780738) |
| TASK-0178 | Repérer plusieurs prix ou kilométrages de même unité dans une version d’annonce | [PR 324](https://github.com/CleMeY15/auto-world/pull/324) · acceptée sur le prototype synthétique à `e4ff8252`, huit workflows du push réussis · [reçu PostgreSQL](https://github.com/CleMeY15/auto-world/actions/runs/46254809207/artifacts/15307512858) · [essais locaux des diagnostics](https://github.com/CleMeY15/auto-world/blob/e4ff82520a4ab01ffacc1170a3cee247e499dbf6/docs/validation/TASK-0178.md#qualification-locale-après-la-fusion-de-task-0177) |
| TASK-0179 | Ouvrir la fiche exacte depuis une colonne de comparaison | [PR 325](https://github.com/CleMeY15/auto-world/pull/325) · acceptée sur le prototype synthétique à `93507dcb`, quatre workflows du push réussis · [retour au comparateur sur Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46258664661/job/141334960639) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46258664661/job/141334960615) |
| TASK-0180 | Arrêter le projet du prototype si son serveur web quitte après le démarrage | [PR 326](https://github.com/CleMeY15/auto-world/pull/326) · acceptée sur le prototype synthétique à `2424d3db`, quatre workflows du push réussis · [arrêt sous verrou et reprise](https://github.com/CleMeY15/auto-world/actions/runs/46262615815/job/141345472790) |
| TASK-0181 | Conserver Mes listes lorsqu’une recherche se termine en arrière-plan | [PR 327](https://github.com/CleMeY15/auto-world/pull/327) · acceptée sur le prototype synthétique à `2badd063`, quatre workflows du push réussis · [focus et navigation sur Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46266530595/job/141360102666) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46266530595/job/141360102718) |
| TASK-0182 | Vérifier la marque et le modèle dans la recherche persistante | [PR 328](https://github.com/CleMeY15/auto-world/pull/328) · acceptée sur le prototype à `3871f983` |
| TASK-0183 | Distinguer une fiche absente d’une lecture incomplète | [PR 329](https://github.com/CleMeY15/auto-world/pull/329) · acceptée sur le prototype synthétique à `46e2de32`, cinq workflows du push réussis · [cas 404 et 503 des fiches V1/V2](https://github.com/CleMeY15/auto-world/actions/runs/46270417431/job/141369867482) |
| TASK-0184 | Continuer la pagination après une actualisation en échec | [PR 330](https://github.com/CleMeY15/auto-world/pull/330) · acceptée sur le prototype synthétique à `17e40f30`, quatre workflows du push réussis · [pagination sur Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46274517141/job/141385043671) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46274517141/job/141385043652) |
| TASK-0185 | Réessayer un rapport de démonstration après une panne du lecteur | [PR 331](https://github.com/CleMeY15/auto-world/pull/331) · acceptée sur le prototype synthétique à `acd1d777`, quatre workflows du push réussis · [navigation entre rapports](https://github.com/CleMeY15/auto-world/actions/runs/46278859660) · [réessai de B2 à la même adresse](https://github.com/CleMeY15/auto-world/blob/acd1d777baed9e8836f4e19b70a66f5be5c08144/roadmap/tasks/TASK-0185-demo-report-recovery.md#vérification-sur-le-main-de-la-pagination) |
| TASK-0186 | Afficher les seuils exacts de kilométrage et de prix appliqués dans la démo | [PR 332](https://github.com/CleMeY15/auto-world/pull/332) · acceptée sur le prototype à `9efa8b25` |
| TASK-0187 | Rétablir la projection de recherche manquante au redémarrage du prototype | [PR 334](https://github.com/CleMeY15/auto-world/pull/334) · acceptée sur le prototype à `b1780dab` |
| TASK-0188 | Ouvrir les filtres dès le retour d’une fiche du catalogue membre | [PR 333](https://github.com/CleMeY15/auto-world/pull/333) · acceptée sur le prototype à `d5242e56` |
| TASK-0189 | Lire les instants UTC des observations de prix et de kilométrage dans le comparateur | [PR 335](https://github.com/CleMeY15/auto-world/pull/335) · acceptée sur le prototype synthétique à `ed9d3070`, quatre workflows du push réussis · [instants UTC sur Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46283181862/job/141411735402) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46283181862/job/141411735246) |
| TASK-0190 | Retrouver les favoris sélectionnés après un échec temporaire de lecture | [PR 336](https://github.com/CleMeY15/auto-world/pull/336) · acceptée sur fixtures à `135c6280`, quatre workflows du push réussis · [reçu du réessai](https://github.com/CleMeY15/auto-world/actions/runs/46232671578/artifacts/15299270104) |
| TASK-0191 | Conserver les ajouts successifs de favoris depuis deux onglets de démonstration | [PR 337](https://github.com/CleMeY15/auto-world/pull/337) · acceptée sur le prototype à `69a731e5`, quatre workflows du push réussis |
| TASK-0192 | Conserver les favoris de session après une écriture dans un autre onglet | [PR 338](https://github.com/CleMeY15/auto-world/pull/338) · acceptée sur le prototype à `7ab52406`, quatre workflows du push réussis |
| TASK-0193 | Conserver les résultats de recherche qui deviennent périmés pendant la lecture | [PR 339](https://github.com/CleMeY15/auto-world/pull/339) · acceptée sur le prototype à `c4d6d0cf`, six workflows du push réussis |
| TASK-0194 | Mesurer le premier affichage de la fiche ouverte au clavier | [PR 340](https://github.com/CleMeY15/auto-world/pull/340) · acceptée sur fixtures à `bbf55995`, quatre workflows du push réussis |
| TASK-0195 | Préserver les favoris lorsque la taille ou la version du stockage est inconnue | [PR 341](https://github.com/CleMeY15/auto-world/pull/341) · acceptée sur le prototype à `f94c3ad5`, quatre workflows du push réussis |
| TASK-0196 | Préserver les recherches et comparaisons de version future | [PR 342](https://github.com/CleMeY15/auto-world/pull/342) · acceptée sur le prototype à `df25ab37`, quatre workflows du push réussis |
| TASK-0197 | Conserver les recherches et comparaisons de session quand un autre onglet écrit | [PR 343](https://github.com/CleMeY15/auto-world/pull/343) · acceptée sur le prototype à `9f425b6b`, quatre workflows du push réussis |

Le 28 novembre, TASK-0155 a été acceptée sur `main@54a88547` après les [40 inspections du catalogue privé](https://github.com/CleMeY15/auto-world/actions/runs/46171076058) et le [parcours persistant](https://github.com/CleMeY15/auto-world/actions/runs/46171076065). TASK-0153 a ensuite été acceptée sur `main@dc7eb79e` avec 706 tests navigateur réussis, dix exclusions existantes et les dix phases du prototype persistant réussies. [Bilan du partage de recherche](https://github.com/CleMeY15/auto-world/pull/300).

TASK-0154 est acceptée sur fixtures sur `main@cc08d834`. Les quatre workflows du push ont réussi à la première tentative. Le partage de fiche conserve le retour vers la recherche ou les favoris. [Qualification après fusion](https://github.com/CleMeY15/auto-world/pull/301).

TASK-0157 est acceptée sur fixtures sur `main@e39b45db`. Les quatre workflows du push ont réussi dès la première tentative. Le [catalogue privé](https://github.com/CleMeY15/auto-world/actions/runs/46178625004/artifacts/15276563552) compte 40 inspections et le [prototype persistant](https://github.com/CleMeY15/auto-world/actions/runs/46178624949/artifacts/15276009544) dix phases. Les deux parcours locaux du test Chromium dédié couvrent les gestes sur la fiche. [Bilan de la galerie](https://github.com/CleMeY15/auto-world/pull/302).

TASK-0156 est acceptée sur fixtures sur `main@72717172`. Sur Chromium et WebKit, le tri à 320 px et 200 % est lisible et se soumet au clavier sans JavaScript. Les quatre workflows ont réussi dès la première tentative, avec 708 scénarios UI réussis et dix exclusions existantes. [Journal du tri](https://github.com/CleMeY15/auto-world/actions/runs/46181377530/job/141091474612) · [Captures de la CI](https://github.com/CleMeY15/auto-world/actions/runs/46181377530/artifacts/15278870680).

TASK-0158 est acceptée sur le prototype synthétique à `main@b476e783`. Les quatre workflows de ce push ont réussi dès la première tentative. L’impression du dossier préparé et de la liste vierge passe sur Chromium et WebKit, et les deux PDF A4 produits par Chromium figurent dans l’[artefact de la CI](https://github.com/CleMeY15/auto-world/actions/runs/46183561798/artifacts/15279456999). [Bilan de la PR 304](https://github.com/CleMeY15/auto-world/pull/304).

Les recherches enregistrées de TASK-0159 sont acceptées sur fixtures sur `main@0b5c81ca`. Les quatre workflows ont réussi à la première tentative sur l’arbre revu `4d845ef6`, avec 710 parcours UI réussis, dix exclusions existantes, 40 inspections du catalogue privé et les dix phases du prototype persistant. [CI du push](https://github.com/CleMeY15/auto-world/actions/runs/46186617393) · [PR 305](https://github.com/CleMeY15/auto-world/pull/305).

La comparaison des favoris de TASK-0160 est acceptée sur fixtures sur `main@048e9109`, arbre `9d9e2b32`. Les quatre workflows ont réussi à la première tentative. La CI compte 710 parcours UI réussis et dix exclusions. Le catalogue privé compte 41 contrôles, dont la comparaison sur Chromium mobile (LCP 72 ms, CLS nul). Le prototype persistant a réussi ses dix phases. [CI du push](https://github.com/CleMeY15/auto-world/actions/runs/46189076441) · [Catalogue privé](https://github.com/CleMeY15/auto-world/actions/runs/46189076482/artifacts/15281176878) · [PR 306](https://github.com/CleMeY15/auto-world/pull/306).

La navigation entre fiches de TASK-0161 est acceptée sur le prototype synthétique à `main@fabe6c24`, arbre `7b59cb92`. Les cinq workflows du push ont réussi à la première tentative. La CI compte 710 parcours réussis et dix exclusions. Le catalogue privé a validé 45 inspections, dont la navigation sur Chromium et WebKit aux deux formats et le retour après retrait sans JavaScript sur Chromium mobile. Le prototype persistant a réussi ses dix phases. [CI](https://github.com/CleMeY15/auto-world/actions/runs/46191732576) · [Catalogue privé](https://github.com/CleMeY15/auto-world/actions/runs/46191732594) · [PR 307](https://github.com/CleMeY15/auto-world/pull/307).

La CI navigateur parallèle de TASK-0173 est acceptée sur `main@cbef4a4e`, arbre `edde7ef5`. Les trois workflows du push ont réussi au premier essai. La CI a pris 17 min 38 s du premier job au dernier, pour 27 min 28 s de temps cumulé. Son inventaire est identique à celui de la source avec 710 tests réussis, dix exclusions, aucun nouvel essai et 1 405 fichiers bruts. Le prototype persistant a réussi ses dix phases. [Rapport navigateur](https://github.com/CleMeY15/auto-world/actions/runs/46193829135/artifacts/15283810692) · [Prototype persistant](https://github.com/CleMeY15/auto-world/actions/runs/46193829163/artifacts/15282034791).

Le diagnostic d’ingestion de TASK-0162 est accepté sur le prototype synthétique à `main@d26cb7f3`, arbre `fac10656`. Les huit workflows du push ont réussi à la première tentative. Les 17 phases de validation des données incluent la restauration et la vérification de la somme SHA-256 de l’objet brut relu. Le prototype persistant a réussi ses dix phases. La CI compte 710 parcours réussis et dix exclusions. Le scénario propre à la commande, avec deux périmètres et une coupure de connexion, a été vérifié sur PostgreSQL en local. [Reçu des données](https://github.com/CleMeY15/auto-world/actions/runs/46195523394/artifacts/15283468756) · [Validation de la commande](https://github.com/CleMeY15/auto-world/blob/d26cb7f3152139d23ba900e7975fbfe98fb8b4a5/docs/validation/TASK-0162.md) · [PR 308](https://github.com/CleMeY15/auto-world/pull/308).

Le diagnostic de publication de TASK-0163 est accepté sur le prototype synthétique à `main@13f84bb7`, arbre `416fa6bd`. Les cinq workflows du push ont réussi à la première tentative. Le job de projection a exécuté les trois tests de la commande et les quinze phases PostgreSQL/OpenSearch. La CI compte 710 tests navigateur réussis et dix exclusions. Le parcours dédié des deux révisions a été vérifié localement. [Qualification sur main](https://github.com/CleMeY15/auto-world/pull/309) · [Projection du push](https://github.com/CleMeY15/auto-world/actions/runs/46197218768/job/141141035921).

Le diagnostic S3 de TASK-0164 est accepté sur le prototype synthétique à `main@2477b776`. Les sept workflows du push ont réussi dès la première tentative. La CI a exécuté les deux tests du classement S3. Les 17 phases données ont réussi, dont la relecture de l’objet restauré et la vérification de son SHA-256. Le reçu applicatif confirme zéro ligne perdue. [Tests du classement](https://github.com/CleMeY15/auto-world/actions/runs/46199030188/job/141146811140) · [Reçu des données](https://github.com/CleMeY15/auto-world/actions/runs/46199030112/artifacts/15285695023) · [PR 310](https://github.com/CleMeY15/auto-world/pull/310).

Le filtre de dates UTC de TASK-0165 est accepté sur le prototype synthétique à `main@179c386a`. Les quatre workflows du push ont réussi au premier essai. Les deux moteurs ont exercé le filtre sur mobile (390 px) et sur bureau (1 440 px). La CI compte 714 tests navigateur réussis et dix exclusions. Le catalogue privé compte 45 inspections et le prototype persistant dix phases réussies. [Chromium](https://github.com/CleMeY15/auto-world/actions/runs/46200747931/job/141153782519) · [WebKit](https://github.com/CleMeY15/auto-world/actions/runs/46200747931/job/141153782541) · [PR 311](https://github.com/CleMeY15/auto-world/pull/311).

La navigation entre rapports de TASK-0166 est intégrée à `main@a2f73b3e`. Les quatre cas de navigation ont réussi sur Chromium et WebKit. Trois des quatre workflows du push ont réussi. Le catalogue privé a interrompu sa première inspection sur une mesure LCP à zéro. [CI des rapports](https://github.com/CleMeY15/auto-world/actions/runs/46202964936) · [Échec du catalogue](https://github.com/CleMeY15/auto-world/actions/runs/46202964900/job/141159115464).

L’écart de prix de TASK-0167 est accepté sur le prototype synthétique à `main@a705f5e6`. Les quatre workflows du push ont réussi au premier essai. La CI a vérifié l’écart d’un centime et les quatre parcours de rapports de TASK-0166. Les 45 inspections du catalogue ont abouti. La navigation entre fiches a mesuré un LCP de 76 ms sur mobile et 52 ms sur bureau, avec un CLS nul. Le prototype persistant a réussi ses dix phases. [CI du push](https://github.com/CleMeY15/auto-world/actions/runs/46204507095) · [Reçu du catalogue](https://github.com/CleMeY15/auto-world/actions/runs/46204507091/artifacts/15287147240) · [Prototype persistant](https://github.com/CleMeY15/auto-world/actions/runs/46204507080).

Le réessai de lecture d’un favori de TASK-0168 est accepté sur le prototype synthétique à `main@29222299`. Les huit jobs de la source ont réussi. Les quatre workflows du push ont réussi au premier essai. Sur mobile et bureau, Chromium et WebKit ont vérifié le réessai clavier après une erreur et le respect du plafond de quatre lectures. [PR 314](https://github.com/CleMeY15/auto-world/pull/314) · [CI du push](https://github.com/CleMeY15/auto-world/actions/runs/46206270611).

## Catalogue membre : tri et galerie de résultats

La liste permet de trier par prix de vente vérifié, kilométrage, année ou date de capture ou d’export dans les deux sens. Le lecteur applique les critères et le tri avant pagination. Les montants inconnus apparaissent après les prix connus. Chaque carte de plusieurs photos propose les flèches et le balayage tactile. La fiche reste accessible depuis la photo et le titre. [Tests de pagination PostgreSQL](connectors/leboncoin-spike/rust-export/test_catalog_publication.py) · [Parcours mobile et bureau](apps/web/test/private-catalog-browser.mjs)

## Identité AutoFindex et catalogue filtré

Le raccordement des prochains exports Rust aux filtres utilise des attributs structurés rattachés à l’identifiant de l’offre. L’importeur accepte les anciens exports et la vue de provenance du catalogue expose uniquement la projection normalisée. [Installation et restauration](connectors/leboncoin-spike/rust-export/README.md#caractéristiques-des-véhicules-et-modèles)

La recherche détaillée du catalogue membre regroupe marque et modèle, budget, motorisation, carrosserie, année, kilométrage, habitacle, historique et photos. Les critères se combinent dans PostgreSQL avant pagination. Les caractéristiques conservées sur les fiches DOM sont vérifiées par rapport à leur preuve. Les anciens exports Rust gardent leurs caractéristiques inconnues quand leur preuve manque. [Parcours navigateur](apps/web/test/private-catalog-browser.mjs) · [Contrat et qualification](docs/operations/PRIVATE_CATALOG_RELEASE.md#recherche-détaillée)

Le filtre « Prix de vente renseigné » permet de parcourir les annonces dont le prix peut être affiché, sans saisir de budget. Il se combine avec les autres critères et se conserve au changement de page et au retour de fiche. [Parcours du catalogue](apps/web/test/private-catalog-browser.mjs)

L’accueil public reprend le globe et la frise de la présentation AutoFindex. Le catalogue connecté utilise les photos et les prix issus des lots admis. La recherche et les critères de marque, prix, année et kilométrage s’appliquent avant pagination dans PostgreSQL. La qualification en production concerne le frontal public, le lecteur et le site privé de la même version. [Identité visuelle](DESIGN.md) · [Procédure de livraison](docs/operations/PRIVATE_CATALOG_RELEASE.md)

En recette isolée, Chromium et WebKit couvrent l’accueil, la connexion, la liste, les filtres et la fiche sur mobile et ordinateur. Les tests PostgreSQL vérifient les bornes en centimes, les unités de kilométrage, les valeurs absentes et une marque dont le premier résultat se trouve au-delà de la première page non filtrée. [Parcours du catalogue](apps/web/test/private-catalog-browser.mjs) · [Tests PostgreSQL](connectors/leboncoin-spike/rust-export/test_catalog_publication.py)

## Catalogue privé AutoFind — 26 novembre 2026

Le candidat de livraison reprend les travaux des [PR 287](https://github.com/CleMeY15/auto-world/pull/287) et [288](https://github.com/CleMeY15/auto-world/pull/288) sur la base PostgreSQL du projet. La lecture privée a retrouvé 1 022 annonces sur onze pages. L’affichage sur le domaine dépend de l’admission des lots et de la recette du déployeur sur le VPS. [Décision de publication](docs/decisions/ADR-0037-private-postgres-catalog.md)

La version `ff9565e5` en service affiche les photos après activation. Dans la prochaine version, la liste et la fiche afficheront immédiatement la première photo de l’annonce. Le test navigateur couvre le décodage, les erreurs et la navigation dans la galerie sur mobile et ordinateur. La bascule utilise la recette connectée du déployeur.

Les 22 prix publiés du lot DOM proviennent des observations de la source. Pour les exports Rust, le catalogue distingue le prix de vente structuré d’une chaîne extraite du texte de la carte. Une ancienne ligne sans preuve de prix conserve un montant inconnu. [Contrat de l’import Rust](connectors/leboncoin-spike/rust-export/README.md)

TASK-0005, 18 November 2026: [PR252](https://github.com/CleMeY15/auto-world/pull/252)
accepted the PostgreSQL/Gosu capture plan on main `9bbf4d23`. The bounded
two-solve [implementation and validation](docs/validation/TASK-0005-postgres-gosu-material-capture.md#implementation-and-local-verification)
are ready for independent source review. Source/main native evidence and
protected delivery remain pending. TASK-0005/0005A stay IN_PROGRESS; PR251's
raw 159 blockers remain unwaived. The earlier checkpoints below are historical.

TASK-0005, 18 November 2026: [PR250's body checkpoint](https://github.com/CleMeY15/auto-world/pull/250)
accepts the Gosu diagnostic on main `0c2b3d6c1e67c665f7cd1718f18703baf673409e`.
The next [PostgreSQL/Gosu proposal](roadmap/plans/TASK-0005-postgres-gosu-material-capture.md)
is PLAN_REVIEWED / DOCUMENTATION_DELIVERY_PENDING, not selected execution.
TASK-0005/0005A remain IN_PROGRESS; raw243 on that main is unwaived.
Earlier Gosu delivery pending records are historical; full M3 closure, capacity,
retention, admission/support and final gates remain open.

TASK-0005 checkpoint, 17 November 2026: [PR247's final acceptance](https://github.com/CleMeY15/auto-world/pull/247#issuecomment-6964012598)
accepts observation delivery on main `73ad4eddec190f3d6928f41f86c3e33858598683`.
All five main workflows and independent original-evidence reviews pass. The
scanner material-retention row is closed; physical C:/NTFS execution remains
on f630339b, without a new copy or restoration. TASK-0005/0005A stay IN_PROGRESS:
complete service/source/database retention, binary equivalence, admission/support
and final gates remain open; 243 upstream blockers remain unwaived. Continue with
the [M3 material inventory](docs/validation/TASK-0005-managed-m3-preparation.md).
Earlier pending checkpoints below are historical.

TASK-0005 NexusLite checkpoint, 17 November2026 at16:55UTC: the
[actual C:/NTFS copy and manifest-first restoration](docs/validation/TASK-0005-nexus-observation.md)
are independently APPROVED on accepted mainf630339b (PR246): one invocation,
eight passed phases,50 members, retained pair and owned cleanup verified.
The localCopy/localRestore identity observations are in separate source/main
delivery; scanner material-row closure awaits that delivery. TASK-0005/0005A
remain IN_PROGRESS,243 blockers unwaived, admission/support and final gates open.
No further publisher or copy/restoration run. Earlier checkpoints are historical.

TASK-0005 NexusLite checkpoint, 17 November2026: publisher observation delivery
is accepted on main548630df ([PR245](https://github.com/CleMeY15/auto-world/pull/245)).
The real Windows copy attempt failed; no localCopy/localRestore acceptance.
Authenticated original-evidence review and fresh System32/WinSxS observations
support the [reviewed bounded tool-link correction](docs/validation/TASK-0005-windows-tool-links.md).
Local implementation and independent review pass; source/main delivery pending; no new publisher run. TASK-0005/0005A
stay IN_PROGRESS,243 blockers unwaived. Earlier pending checkpoints are historical.

## Point d'entrée courant — 17 novembre 2026

Lire [CURRENT](roadmap/CURRENT.md) pour la passation courte, ses sources et la prochaine action. Les checkpoints datés ci-dessous conservent leur état historique ; leurs intitulés « courant » ne remplacent pas un checkpoint final accepté plus récent.

TASK-0124 est `DONE_FOR_V1_PROTOTYPE` selon le [checkpoint final PR235](https://github.com/CleMeY15/auto-world/pull/235#issuecomment-6745769896), vérifié le 16 novembre : main `f554c475b6748fb1b53281985588fab287c811ed`. Ce constat ne valide pas les révisions ultérieures du dépôt.

À la demande de l'utilisateur, [TASK-0125 — fonctionnement full Codex](roadmap/tasks/TASK-0125-full-codex-workflow.md) installe le mode opératoire et prépare un pilote de six tâches produit admissibles. C'est une tâche de processus distincte, sans nouveau parcours produit, fournisseur, service ou modification des gates. Sa propre livraison reste à vérifier. Les voies VPS et TASK-0005 gardent leurs propriétaires et leurs validations séparées.

TASK-0005 publication checkpoint, 17 November 2026: [actual recovery publication44009258503 and original-evidence review](docs/validation/TASK-0005-publisher-observation.md) pass all14 phases, authenticated readback and cleanup. The eleven-field publisher observation is being delivered separately; no real NexusLite copy/restoration or admission is established. Original failed run43988267108 and UNKNOWN cleanup remain historical; TASK-0005/0005A stay IN_PROGRESS and243 upstream blockers remain unwaived.

TASK-0005 checkpoint, 17 November 2026: the [reviewed publisher inventory/transport correction and bounded recovery](docs/validation/TASK-0005-publisher-inventory-recovery.md) pass final local verification and independent source review; source/main delivery and the new publication remain pending. Original run43988267108 stays FAILED before push, cleanup UNKNOWN, with no accepted publisher tuple. TASK-0005/0005A remain IN_PROGRESS;243 upstream blockers and real NexusLite copy/restoration remain open. Earlier checkpoints below retain their historical scope.

## Checkpoint courant — TASK-0123, 9 novembre 2026

TASK-0122 est `DONE_FOR_V1_PROTOTYPE` sur main `43d3943dced0dc249fba0df49c5749426912e080`, par [PR233 et son checkpoint accepté](https://github.com/CleMeY15/auto-world/pull/233#issuecomment-6740879403). Les quatre validations source/main passent :608 tests navigateur réussis,10 exclusions préexistantes,10 phases persistantes sur deux moteurs ; revue finale indépendante PASS. Les états pending plus anciens sont historiques.

[TASK-0123 — critères enregistrés à la demande](roadmap/tasks/TASK-0123-saved-search-criteria.md) est `IN_PROGRESS`, DoR satisfaite, sur une branche dédiée. Alléger Mes listes avec le composant natif de dépliage existant, sans modifier les critères ni masquer les avertissements. Pas de nouvelle dépendance ni d'infrastructure. Aucune tâche suivante avant son acceptation complète.

Checkpoint local TASK-0123 : `LOCAL_VALIDATED / DELIVERY_PENDING`, qualité Linux et634 tests navigateur réussis (10 exclusions préexistantes), revues indépendantes code et20 captures approuvées. [Preuves et réparation visuelle à200%](docs/validation/TASK-0123.md). Les validations GitHub de la source finale et du main, dont le parcours persistant réel, restent requises.

## Point courant — 9 novembre 2026

Checkpoint TASK-0121 : `LOCAL_TARGET_VALIDATED / DELIVERY_PENDING`,136 tests unitaires web et44 nouveaux scénarios navigateur réussis, qualité locale et revues source/pixels favorables. [Preuves et limites](docs/validation/TASK-0121.md). Suite navigateur complète, parcours persistant réel et acceptation GitHub/main encore requis.

TASK-0120 est `DONE_FOR_V1_PROTOTYPE` sur main `37a6e5ea90a8469491b295b97a41a4a671b587a7`, par [PR231 et son checkpoint accepté](https://github.com/CleMeY15/auto-world/pull/231#issuecomment-6736705415). Les points pré-livraison ci-dessous restent historiques. Incrément suivant : [TASK-0121 — retirer un critère appliqué](roadmap/tasks/TASK-0121-refine-search.md), `IN_PROGRESS`, DoR et revues de plan validées. Réutiliser le formulaire existant, sans recherche automatique, avec annulation bornée ; aucun backend ni nouvelle dépendance. TASK-0005 et ses contrôles restent dans l'autre branche. Aucune tâche suivante avant livraison validée de ce lot.

## Priorité active — prototype V1, 5 novembre 2026

L'utilisateur demande de développer un bon prototype V1 fonctionnel avant de reprendre la sécurité restante de TASK-0005. [ADR-0028](docs/decisions/ADR-0028-v1-prototype-functional-gate.md) remplace le blocage de développement : le [jalon fonctionnel accepté de PR222](https://github.com/CleMeY15/auto-world/pull/222#issuecomment-6656692551), dont les17 phases réelles passent sur main39521a7f, suffit comme dépendance infrastructure **pour le prototype isolé à données fictives**. L'amendement est livré par [PR223 et son checkpoint](https://github.com/CleMeY15/auto-world/pull/223#issuecomment-6657834017), sur main `b785f432` ; cette acceptation ne valide pas les modifications ultérieures.

Prochaine chaîne : TASK-0104 (stockage PostgreSQL), puis TASK-0105 (index/recherche/API), puis TASK-0106 (reprise de l'application). Chaque prédécesseur doit être réellement livré dans ce périmètre avant le suivant. Les autres dépendances, la DoR, les tests fonctionnels, la qualité UI/UX et les protections essentielles restent exigés. TASK-0005A et la qualification sécurité/admission de TASK-0005 sont différées jusqu'à la V1 utilisable ; elles ne sont ni validées ni un motif pour relancer les scanners pendant le développement du prototype. Production, publication publique et données réelles restent interdites avant leur qualification distincte.

Les points de suivi datés ci-dessous sont conservés comme historiques ; leurs anciens blocages TASK-0104–0106 sont remplacés uniquement pour cette voie prototype.

TASK-0104 est `DONE_FOR_V1_PROTOTYPE` sur main `87e873276b92c83b50dbb1f1e07c2aafd62f5cea`, par [PR224 et son checkpoint final](https://github.com/CleMeY15/auto-world/pull/224#issuecomment-6662552697) : stockage transactionnel PostgreSQL avec le pilote standard `pg`, sans ORM ni nouvel orchestrateur. [Les preuves de validation](docs/validation/TASK-0104.md) conservent le détail des contrôles.

TASK-0105 est `DONE_FOR_V1_PROTOTYPE` sur main `2e37541427cc2e8a871822c613d4c05272412daa`, par [PR226 et son checkpoint final](https://github.com/CleMeY15/auto-world/pull/226#issuecomment-6666281417). Le plafond incohérent du scénario massif de PR225 a été corrigé sans retirer de contrôle. La qualité et les quinze phases PostgreSQL/OpenSearch passent sur cette révision exacte ; [les preuves historiques](docs/validation/TASK-0105.md) restent conservées.

TASK-0106 est `DONE_FOR_V1_PROTOTYPE` sur main `6a37b3da28a4b5f8dc10100c8e0808baaf6f1f5a`, par [PR227 et son checkpoint final](https://github.com/CleMeY15/auto-world/pull/227#issuecomment-6669154748). La composition, la reprise et la restauration ont été validées ; [les preuves historiques](docs/validation/TASK-0106.md) restent conservées. Cette acceptation ne termine pas tout le site V1 et ne relance pas la qualification TASK-0005.

Incrément actif, 8 novembre 2026 : [TASK-0119 — interface du prototype persistant](roadmap/tasks/TASK-0119-persistent-web-prototype.md), `IN_PROGRESS` sur `codex/task-0119-persistent-web-prototype`. Réutiliser l'interface V2 existante avec le stockage PostgreSQL et l'index OpenSearch, données fictives uniquement ; conserver les descriptions et leur provenance, isoler le mode et les listes locales, prouver les parcours et le redémarrage réels. [ADR-0032](docs/decisions/ADR-0032-persistent-web-prototype.md). L'autre branche et l'aperçu3100 restent intacts. Aucune nouvelle tâche après ce lot avant sa livraison validée.

Checkpoint local TASK-0119, 8 novembre : `LOCAL_VALIDATED / DELIVERY_PENDING`, parcours persistants9/9 et compatibilité V1 sur services réels15/15,518 tests navigateur réussis (10 exclusions préexistantes), qualité et revues indépendantes validées. [Preuves et limites](docs/validation/TASK-0119.md). Cela ne remplace pas l'acceptation de la PR et du main protégé.

Checkpoint main, 9 novembre : PR228 fusionnée normalement, cinq validations d'intégration réussies. Un contrôle de réactivité de la comparaison dépasse100ms ; correction ciblée dans [PR229](https://github.com/CleMeY15/auto-world/pull/229), sans relever le seuil ni retirer de contrôles. Correction validée localement : qualité Linux native,520 tests navigateur réussis (10 exclusions existantes), ouverture locale maximale31.1ms/100ms, revues indépendantes favorables. Le parcours persistant GitHub de PR229 passe9/9 ; un ancien test à deux horloges a ensuite été stabilisé, avec régression déterministe, toutes ses assertions conservées et nouvelle qualité locale réussie. TASK-0119 reste `IN_PROGRESS` jusqu'à acceptation GitHub/main de cette correction ; aucune tâche suivante engagée.

## North Star

Point courant, 9 novembre 2026 : TASK-0119 est `DONE_FOR_V1_PROTOTYPE` sur main `293a218c0750ee693ad1c426e91629816cfa238d`, par [PR229 et son checkpoint accepté](https://github.com/CleMeY15/auto-world/pull/229#issuecomment-6730265143). Les états pré-livraison ci-dessus sont conservés comme historiques. Incrément autorisé suivant : [TASK-0120 — recherche par mots](roadmap/tasks/TASK-0120-keyword-search.md), `IN_PROGRESS`, sur une branche dédiée. Réutiliser les marques/modèles fictifs et le moteur existants, conserver sauvegardes/liens/qualité UI, sans nouvelle dépendance ni collecte. TASK-0005 reste une qualification distincte dans l'autre chat ; aucune admission n'est déduite de cette progression produit.

Checkpoint local TASK-0120, 9 novembre : `LOCAL_VALIDATED / DELIVERY_PENDING`. Recherche par mots implémentée, qualité Linux native et532 scénarios navigateur réussis (10 exclusions préexistantes), revues indépendantes code/architecture/pixels favorables. [Preuves](docs/validation/TASK-0120.md). Restent l'intégration persistante réelle et l'acceptation GitHub/main ; aucune tâche suivante engagée.

Dernier incrément produit livré : [TASK-0114 — accès guidé au simulateur officiel de carte grise](roadmap/tasks/TASK-0114-official-registration-guide.md), DONE_ON_MAIN par [PR190 et son checkpoint final](https://github.com/CleMeY15/auto-world/pull/190#issuecomment-6352642818), le 23 octobre 2026 (Europe/Paris). Une page statique prépare l'utilisateur puis ouvre explicitement le simulateur Service Public ; aucun moteur fiscal ni collecte de données n'est recréé. [CI de la tête de PR](https://github.com/CleMeY15/auto-world/actions/runs/39857059485) et [CI du main fusionné, tentative 2](https://github.com/CleMeY15/auto-world/actions/runs/39859732751/attempts/2) SUCCESS : 375 tests navigateur réussis et 7 exclusions préexistantes par run, sans échec ni retry de test rapporté. La tentative 1 du main reste CANCELLED pendant l'installation des dépendances navigateur ; sa preuve est conservée. Revues indépendantes et identités exactes figurent dans [le registre de livraison](roadmap/DELIVERY.md).

Ce suivi consigne la livraison acceptée de TASK-0114, pas la validation d'une modification documentaire ultérieure. Les fiches de tâche et de validation conservent leur état historique pré-livraison ; le checkpoint final fait foi pour l'acceptation. TASK-0005/0005A restent IN_PROGRESS et TASK-0104 à TASK-0106 restent bloquées. Aucune infrastructure ni source réelle n'est admise ; aucune nouvelle tâche fonctionnelle n'est sélectionnée par cette mise à jour.

Construire le moteur de recherche et d'intelligence automobile mondial le plus rapide, complet et utile à la décision : une recherche unique multi-pays/multi-sources, web+iOS+Android, langage naturel, historique véhicule, scoring d'affaires et de confiance, coût rendu/immatriculé en France, alertes et données B2B.

Incrément produit en cours, mis à jour le 24 octobre 2026 : [TASK-0115 — guide acheteur vers HistoVec](roadmap/tasks/TASK-0115-official-history-guide.md), IN_PROGRESS / LINUX_VALIDATION_PENDING. Une page d'orientation vers le service officiel, sans récupération de rapport ni données véhicule, conformément à [ADR-0025](docs/decisions/ADR-0025-official-history-guide.md). Les18 nouveaux cas navigateur et les autres gates locaux passent ; un dépassement de performance de la comparaison sous Windows, également reproduit sur le main accepté propre, reste explicitement consigné. L'amendement revu séquentiellement par Architect puis Critic autorise la publication d'une PR, pas une validation locale complète : CI Linux source et main complètes, sans échec ni retry, et revue visuelle indépendante restent exigées. Ce choix ne débloque aucune tâche infrastructure ou source réelle.

Le produit ne doit pas seulement aider à trouver une annonce. Il doit aider à trouver, comprendre, vérifier, comparer, importer et acheter le bon véhicule.

L'expérience utilisateur doit être un avantage concurrentiel majeur : interface premium, extrêmement fluide, très épurée et simple à comprendre au premier regard, tout en restant complète pour les utilisateurs avancés. La référence est le niveau de clarté, cohérence, finition, fluidité et simplicité associé aux meilleurs produits Apple — sans copier leurs assets, branding ou écrans.

## Strategic Moats — actifs à construire dès le début
1. Vehicle Graph : l'entité véhicule est distincte des annonces et conserve ses observations successives.
2. Vehicle Knowledge Graph : taxonomie versionnée marques/modèles/générations/versions/moteurs/options/codes constructeurs.
3. Historical Market Graph : first_seen/last_seen, prix, kilométrages, vendeurs, pays, réapparitions et changements de source.
4. Provenance Graph : chaque donnée critique possède source, observed_at, méthode et niveau de confiance.
5. Golden Datasets : corpus vérifiés pour normalisation, déduplication, pricing, VIN, specs et IA.
6. Direct Supply Network : API/feeds directs concessionnaires et partenaires afin de réduire progressivement la dépendance aux marketplaces.
7. Market Intelligence : comparables, liquidité, décote, temps de vente, indices pays/modèles et produits B2B.

## Principes non négociables
- Mobile-first, API-first, event-driven lorsque pertinent.
- UI/UX premium first-class ; jamais repoussée au polish final.
- Design system partagé web/mobile avant prolifération des écrans.
- Simplicité apparente + puissance progressive.
- Navigation courte, cohérente et prévisible.
- États loading/skeleton/empty/error/offline/success conçus explicitement.
- Validation visuelle/UX, accessibilité et performance perçue obligatoires avant Done.
- VehicleEntity != Listing : ne jamais modéliser le produit comme une simple table d'annonces.
- Provenance obligatoire pour chaque champ critique.
- Valeurs contradictoires conservées comme observations ; aucune écrasée silencieusement.
- Raw payloads immuables + données canoniques versionnées et rejouables.
- Connecteurs isolés ; une panne source ne casse pas la plateforme.
- Déduplication probabiliste mais explicable.
- IA hors du chemin critique lorsqu'une règle déterministe suffit.
- LLM interdit comme source d'une donnée fiscale, VIN, technique, pollution, prix ou historique non vérifiée.
- Recherche cible <500 ms p95 hors génération IA.
- Aucune source sans statut d'usage documenté.
- Feature flags pour fonctionnalités risquées.
- Internationalisation structurelle dès le schéma : langues, monnaies, km/miles, kW/ch, conduite, fiscalité, normes.

## Vehicle Intelligence Layer
Chaque annonce doit progressivement résoudre vers :
Listing -> VehicleEntity -> Identity/VIN -> Specs -> Emissions -> History -> Provenance -> Trust -> Market Value -> Deal Score -> Registration/Import -> Total Cost.

### VIN & Identity Resolver
- VIN lorsqu'il est légalement/contractuellement disponible ; sinon résolution marque/modèle/génération/version/moteur/année.
- décodage VIN via sources autorisées et données constructeurs/partenaires ;
- contrôle de cohérence VIN vs annonce ;
- conservation du niveau de confiance ;
- jamais inventer un VIN ou une caractéristique absente.

### Vehicle History Gateway
Architecture multi-fournisseurs : Histovec lorsque le parcours et l'éligibilité le permettent, CarVertical ou autres partenaires commerciaux si intégration/affiliation autorisée, bases partenaires/constructeurs et notre propre historique d'observation. Si aucune API/licence ne permet d'afficher les données, l'UI route explicitement l'utilisateur vers le fournisseur au lieu de prétendre posséder le rapport.

### Specs & Emissions Resolver
Résoudre avec provenance : puissance kW/ch, cylindrée, énergie, transmission, masse, norme Euro, CO2 WLTP/NEDC selon contexte, consommation, autonomie électrique, puissance fiscale lorsque connue/calculable, caractéristiques utiles à l'immatriculation/import. Priorité aux sources officielles/licenciées et au VIN ; fallback modèle/version avec confiance affichée.

### French Registration Engine
Moteur versionné par date et règles officielles permettant d'estimer le coût d'immatriculation français avec le minimum de saisie utilisateur. Les paramètres régionaux, énergie, puissance fiscale, âge/date de première immatriculation, émissions, exonérations/réductions et taxes applicables sont des règles versionnées avec source et effective_from/effective_to. Le calcul doit distinguer véhicule déjà immatriculé en France, import UE/EEE et import hors UE. Les estimations doivent exposer hypothèses et incertitude.

### Landed Cost / Total Acquisition Cost
Pour les imports : prix converti, transport/logistique, assurance transport si applicable, droits/taxes applicables selon origine et preuve d'origine, TVA lorsque applicable, homologation/RTI/COC selon cas, fiscalité environnementale applicable, immatriculation et autres frais documentés. Chaque poste est séparé, versionné et explicable. Ne jamais afficher un faux total précis lorsqu'une donnée obligatoire manque.

### Trust Score
Score distinct du Deal Score : incohérences VIN/specs/km/prix, photos réutilisées, anomalies historiques, contradictions entre sources, vendeur/source, données manquantes. Le score doit être explicable et ne jamais présenter une suspicion algorithmique comme un fait établi.

### Deal Score & Pricing
Valeur marché + intervalle de confiance + comparables + impact km/âge/options/pays + liquidité + historique de prix. Aucun score si la confiance minimale n'est pas atteinte.

### Computer Vision
Détection assistée depuis photos : couleur, carrosserie, jantes, certains équipements visibles, doublons via perceptual hash et anomalies évidentes. Les inférences CV sont marquées comme telles et ne remplacent pas une donnée certifiée.

## AI Buying Agent
L'IA devient un agent d'aide à l'achat outillé : comprendre une recherche naturelle, appeler Search/Compare/History/Pricing/Registration/Import/SaveSearch, expliquer les résultats et surveiller une recherche. Les outils déterministes et bases restent autoritaires. Toute affirmation importante doit être traçable vers les données.

## Expérience produit cible
- Search : langage naturel + filtres progressifs.
- Explore : filtres experts, carte et zones géographiques/rayons.
- Deals : opportunités fondées sur Pricing + confiance.
- Vehicle Detail : photos d'abord, informations décisionnelles ensuite.
- Verify : historique externe/interne, VIN, provenance et Trust Score.
- France Cost : carte grise et coût rendu/immatriculé.
- Compare : 3-5 véhicules, différences automatiquement mises en évidence + explication IA.
- Watch : alertes nouvelles annonces, baisse de prix, deal détecté.
- Garage : favoris, comparaisons, recherches sauvegardées.
- Share : liens propres vers véhicule/comparaison/recherche pour acquisition organique.

## Platform capabilities supplémentaires
- Search géographique mondiale : rayon, pays inclus/exclus, distance vendeur et transport estimé.
- Source Registry opérationnel avec health score, volume, droits, fraîcheur, couverture, erreurs et coût.
- Internal Ops Console pour inspecter ingestion, mapping, dedup, provenance, anomalies, pricing et incidents.
- Feedback loop utilisateur : signaler mauvaise version, doublon, option ou information ; corrections auditables vers golden datasets.
- Event model : listing.created/updated/removed, price.changed, mileage.changed, vehicle.matched, history.updated, deal.detected, trust.changed.
- Market indices : prix, décote, liquidité, jours en stock, pays les moins chers, évolution temporelle.

## Stack de référence
Web: Next.js + TypeScript. Mobile: React Native/Expo. Backend: TypeScript/Fastify ou NestJS; Python pour ML/data si utile. PostgreSQL, OpenSearch, Redis, S3-compatible, queues/events, Terraform, GitHub Actions, OpenTelemetry.

## Direction UI/UX
Le produit doit paraître simple même lorsqu'il orchestre des millions d'annonces et des dizaines de filtres. Grandes surfaces respirantes, hiérarchie typographique nette, animations utiles et courtes, cartes lisibles en <2 secondes, photos mises en valeur, conventions natives iOS/Android, dark mode, aucune UI d'administration brute exposée au client. Contrat : `docs/PRODUCT_UX.md`.

## Macro-phases
### P0 — Fondation
Architecture, repo/CI, contrats, VehicleEntity/Listing/Observation, provenance, taxonomie v1, Source Registry, event vocabulary, threat model, UX/design foundation, règles de versioning fiscal.
### P1 — Vertical Slice
D'abord une tranche de développement/CI sur données synthétiques explicitement étiquetées, sans images ni source réseau, puis 1-3 sources autorisées après leurs gates de droits et d'infrastructure : ingestion -> raw -> normalisation -> VehicleEntity -> provenance -> index -> API -> UI premium -> favoris. La preuve synthétique ne vaut ni admission des quatre services ni autorisation d'une source réelle. Historique d'observation dès ce stade.
### P2 — MVP France/Allemagne/Corée
10-20 sources, web+app, comptes, alertes, dedup v1, historique prix, recherche IA v1, VIN/specs v1, emissions v1, registration France v1 et routing historique externe.
### P3 — Product Market Fit
Pricing/Deal Score, Trust Score, import/landed cost, compare, recommandations, computer vision ciblée, premium, analytics, UX optimization.
### P4 — Europe + Asie
50-100+ sources, millions d'annonces, dealer feeds, B2B alpha, Vehicle Graph enrichi, multi-fournisseurs history/specs.
### P5 — Global Platform
20M+ annonces uniques potentielles, API B2B, market indices/data products, internationalisation mondiale et réseau direct de fournisseurs.

## Workstreams
A Product/UX & Design System; B Data Acquisition/Connectors; C Vehicle Knowledge Graph & Canonical Data; D Search/Geo; E Dedup/Vehicle Graph; F AI/NLP/CV; G Pricing/Deal Score/Market Intelligence; H VIN/History/Trust; I Specs/Emissions; J French Registration & Import/Landed Cost; K Accounts/Alerts/Share; L Dealer/B2B; M Platform/DevOps/SRE/Ops Console; N Security/Privacy/Legal; O Analytics/Growth/Feedback/Evals.

## Dépendances structurantes
- AI Search dépend de taxonomy + Search API déterministe.
- Vehicle History dépend de contrats fournisseurs + identity resolver.
- Registration dépend de specs/emissions + règles officielles versionnées + localisation utilisateur.
- Import Cost dépend de provenance/origine + règles versionnées ; ne jamais confondre pays de vente et origine douanière.
- Trust dépend de provenance + identity + historique ; Deal Score reste séparé.
- Deal Score dépend de history + comparables + quality gates.
- Alerts dépend d'événements idempotents + requêtes canoniques sauvegardées.
- Computer Vision ne devient source autoritaire que pour des champs explicitement permis et avec confiance.
- Global rollout dépend du Source Registry + i18n + unités + monnaies + taxes.

## Quality Gates spécifiques
- Golden dataset de référence avant dédup probabiliste/IA/pricing en production.
- Toute règle fiscale : source officielle, date d'effet, tests de cas limites, version et audit trail.
- Toute donnée VIN/history/specs : licence/statut d'usage + provenance + confidence.
- Toute estimation import : détail par poste + hypothèses + date des règles.
- Toute feature utilisateur : revue UX/visuelle + accessibility + performance.
- Toute suspicion Trust : formulation non diffamatoire, explicable et contestable/corrigeable.

## Stop conditions
Stopper une intégration si droits incertains, usage interdit, instabilité chronique, coût injustifié ou qualité dangereuse. Ne jamais livrer : filtres LLM non validés, scraper monolithique, UI couplée aux sources, règle fiscale non versionnée, donnée VIN/spec/pollution inventée, rapport historique présenté comme vérifié sans source, ranking sponsorisé invisible, Deal/Trust Score non explicable ou UI brute considérée temporaire.

## Exécution
La source de vérité opérationnelle est `roadmap/`. Codex lit `AGENTS.md`, puis cette roadmap, puis l'epic actif. Une tâche READY au plus peut avancer dans chaque voie indépendante définie par [ADR-0012](docs/decisions/ADR-0012-synthetic-development-lane.md), amendé par [ADR-0028](docs/decisions/ADR-0028-v1-prototype-functional-gate.md) pour inclure le prototype synthétique avec conteneurs. Dans chaque voie, respecter l'ordre des dépendances ; un travail partagé exige coordination avant modification. TASK-0006 reste le plan synthétique accepté ; la qualification sécurité P0 de TASK-0005/0005A est différée et ne préempte pas la chaîne prototype TASK-0104→0105→0106. Les Strategic Moats doivent influencer les décisions d'architecture même lorsqu'une fonctionnalité correspondante n'est livrée que dans une phase ultérieure.

## Historique du suivi produit

Point de suivi du 22 octobre 2026, antérieur à la livraison de TASK-0114, conservé sans réécriture ; il ne représente pas l'état de livraison courant :

Incrément produit en cours : [TASK-0114 — accès guidé au simulateur officiel de carte grise](roadmap/tasks/TASK-0114-official-registration-guide.md), à la demande explicite de réutiliser Service Public. Une page statique prépare l'utilisateur puis ouvre le service officiel ; aucun moteur fiscal ni collecte de données n'est recréé. Le [correctif de dépendances PR189 est accepté sur main](https://github.com/CleMeY15/auto-world/pull/189#issuecomment-6351380809) et intégré. TASK0114 est LOCAL_VALIDATED / DELIVERY_PENDING : gates locaux complets,375 tests navigateur réussis/7 exclusions préexistantes et revue visuelle APPROVE ; la livraison finale tête de PR/main reste un gate distinct, consigné dans le checkpoint de sa PR. Ce point de suivi n'est pas une déclaration Done et ne modifie pas les dépendances infrastructure.

Dernier incrément produit livré : [TASK-0113 — liens de comparaison synthétique](roadmap/tasks/TASK-0113-synthetic-comparison-links.md), DONE_ON_MAIN par [PR184 et son checkpoint final](https://github.com/CleMeY15/auto-world/pull/184#issuecomment-6301516770), le 20 octobre 2026. [CI de la tête de PR](https://github.com/CleMeY15/auto-world/actions/runs/39493715293) et [CI du main fusionné](https://github.com/CleMeY15/auto-world/actions/runs/39495578353) SUCCESS : 361 tests navigateur réussis et 7 exclusions préexistantes par run, sans échec ni retry rapporté. Le lien local référence 2–3 publications de démonstration ; leur lecture actuelle reste explicite, sans données figées ni identité de véhicule réel. Les preuves exactes sont consignées dans [le registre de livraison](roadmap/DELIVERY.md). Cette livraison produit n'admet aucune infrastructure ni source réelle et ne débloque pas TASK-0104 à TASK-0106.

Point de suivi antérieur à la livraison de TASK-0113, conservé sans réécriture ; il ne représente pas l'état de livraison courant :

Incrément produit indépendant : [TASK-0112 — liens de publication synthétique](roadmap/tasks/TASK-0112-synthetic-publication-links.md), implémentation et validation locale approuvées (291 tests navigateur réussis par plateforme Windows/Linux), livraison finale soumise aux CI de la tête de PR puis du main protégé. TASK-0111 est livré par [PR180 et son checkpoint](https://github.com/CleMeY15/auto-world/pull/180#issuecomment-6251833551), CI du main39140493041 SUCCESS. Les liens de publication pointent vers la lecture actuelle de la démo locale, sans figer les données ni identifier un véhicule réel. Cette voie n'admet aucune infrastructure et ne débloque pas TASK-0104 à0106.

## Checkpoint courant — 9 novembre 2026, après TASK-0121

TASK-0121 est `DONE_FOR_V1_PROTOTYPE` sur main `7ea0d333babb74dd993aaf14684d4e10f4852e3f`, par [PR232 et son checkpoint accepté](https://github.com/CleMeY15/auto-world/pull/232#issuecomment-6738946552). Qualité et parcours persistant réussis sur source et main ;576 scénarios navigateur réussis,10 exclusions préexistantes. Les anciens états pending ci-dessus restent historiques.

[TASK-0122 — renommer une recherche enregistrée](roadmap/tasks/TASK-0122-rename-saved-searches.md) est `IN_PROGRESS`, DoR et revues Architect/Critic validées, sur une branche isolée. Réutiliser le mécanisme des comparaisons sans modifier les critères. Candidat suivant, seulement après acceptation0122 : présentation progressive des critères dans Mes listes. Aucune qualification TASK-0005 ni admission de données réelles n'est déduite de ces incréments.

## Checkpoint courant — 9 novembre 2026, après TASK-0123

Les points précédents restent historiques. TASK-0122 est acceptée par [PR233](https://github.com/CleMeY15/auto-world/pull/233#issuecomment-6740879403), et TASK-0123 est `DONE_FOR_V1_PROTOTYPE` sur main `79ccf8781a7c396b3dd590ee306a3aab5763aaf2`, [checkpoint final PR234](https://github.com/CleMeY15/auto-world/pull/234#issuecomment-6742762179). Qualité et parcours persistant réussis sur source/main ;634 tests navigateur réussis,10 exclusions préexistantes, aucun échec/retry.

[TASK-0124 — trier directement les résultats](roadmap/tasks/TASK-0124-results-sort.md) est `LOCAL_VALIDATED / DELIVERY_PENDING`, sur une branche isolée intégrant main `b4b17be` sans conflit. Tri déterministe existant avec soumission explicite, critères acceptés exacts et remise à zéro de pagination ;668 tests navigateur réussis/10 exclusions préexistantes, gates globaux intégrés et revues code/architecture/pixels favorables. La livraison source/main reste obligatoire, voir [les preuves](docs/validation/TASK-0124.md). Candidat suivant après acceptation seulement : navigation précédente/suivante dans les annonces déjà chargées. TASK-0005 reste une voie séparée ; aucune admission de données réelles n'est déduite de ce travail.

Voie produit du 18 novembre 2026 : [TASK-0126 — parcourir les annonces déjà chargées](roadmap/tasks/TASK-0126-loaded-listing-navigation.md) en validation, première entrée du pilote après acceptation de PR243. [Passation](roadmap/CURRENT.md).

Voie indépendante TASK-0130 (18 novembre 2026) : [préparation de l'accès web privé](roadmap/tasks/TASK-0130-private-web.md), activation réservée au parent après [gates](docs/operations/PRIVATE_WEB.md).
