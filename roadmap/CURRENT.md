# Passation courante

## État au 14 décembre 2026

Pilote : Claude Opus 5.5. Mis à jour le 14 décembre au soir. Le propriétaire a demandé d'enchaîner les travaux ci-dessous dans l'ordre, sans nouvelle validation entre deux tâches. Les mises en production restent soumises à son accord nommé. Aucune PR n'est ouverte à cette date. Ce tableau remplace les états antérieurs des sections suivantes.

| Voie | État | Prochaine action |
| --- | --- | --- |
| Collecte Le Parking ([TASK-0222](tasks/TASK-0222-leparking-continuous-collection.md)) | En service depuis le 13 décembre (PR 398). Arrêt le 13 décembre à 21:48 UTC sur un faux refus, corrigé par la PR 404 et repris le 14 décembre à 06:28 UTC. Cycle 1 terminé le 14 décembre au soir : 1 995 311 annonces vues, 4 erreurs transitoires reprises sans arrêt. Catalogue de 1 999 362 annonces au rafraîchissement suivant. | Surveiller le cycle 2. Changer l'en-tête `User-Agent: AutoWorld/1.0` seulement avec l'accord du propriétaire ([TASK-0226](tasks/TASK-0226-autofindex-name.md)) |
| Demandes d'accès ([TASK-0220](tasks/TASK-0220-access-requests.md)) | En service, formulaire fermé (`AW_ACCESS_OPEN=0`), depuis le 14 décembre à 05:36 UTC. `main@875b34b0` publié, build `yBuBmC6TdjFqH_AwCVrAU`. Outillage d'activation et de retour arrière corrigé par [TASK-0225](tasks/TASK-0225-access-activation-followups.md) (PR 411), y compris la reprise de cette activation sans pointeur. | Rôle staff : commande à lancer par le propriétaire depuis un terminal interactif. Ouverture : SMTP, contact et mentions légales à fournir. Avant tout retour arrière, constater l'état réel et `/root/aw-access-0220-20261213/B.txt` |
| Analyse d'annonce (M1) | Analyseur accepté (0209), suites (0218, PR 390), ouverture membre ([TASK-0223](tasks/TASK-0223-member-analyser.md), PR 402) | M1 terminé ; M3 suit |
| Coût réel (M2) | Carte grise France (0210). Import Allemagne → France ([TASK-0219](tasks/TASK-0219-import-de-fr-cost.md)) intégré. Barèmes 2027 : [TASK-0224](tasks/TASK-0224-registration-tariffs-2027.md), étape A fusionnée (PR 409), approuvée en revue ; aucun des 13 tarifs régionaux complets n'est encore établi, base Île-de-France 59,95 €/CV | Acceptation de l'étape A par le propriétaire. Reconsultations les 16, 17, 18 et 21 décembre, puis au 1er janvier ; vérifier l'art. 7 IDFM sur pièce. Étape B après acceptation |
| Retrouver son dossier (M3) | [TASK-0208](tasks/TASK-0208-member-library.md) intégrée (PR 406) sous `AUTOFIND_MEMBER_LIBRARY`, désactivé par défaut | Activation hébergée : empreinte nginx dans le publisher, rétention des sauvegardes, essai sur appareil réel, accord du propriétaire. Puis alertes |
| Comparaison directe | [TASK-0206](tasks/TASK-0206-direct-comparison.md) intégrée (PR 408) | Publication avec le prochain build. Le propriétaire juge le masquage de la liste à la perte de focus en mode local |
| Historique des prix ([TASK-0227](tasks/TASK-0227-leparking-price-history.md), [ADR-0051](../docs/decisions/ADR-0051-leparking-price-history.md)) | Ouverte et réalisée le 16 décembre (lecteur, vue `security_barrier`, section de fiche derrière `AUTOFIND_PRICE_HISTORY`). Revue 2 APPROUVÉE (Opus 5.5 en dernier recours, quota Antigravity épuisé) | Fusionnée (PR 414). Accords nommés du propriétaire attendus : migration 010 sur la base réelle, puis indicateur |
| Stock utile ([TASK-0204](tasks/TASK-0204-useful-inventory-baseline.md)) | Référence synthétique, puis référence réelle Le Parking du 7 décembre (PR 403, 799 988 offres) | Lot A (outil adapté au cycle continu, comparaison, retraits, variations de prix) approuvé en revue 3 le 16 décembre ; banc 2,1 M offres en 95 à 113 s sur 300 s. Lot B : mesure réelle après accord nommé du propriétaire sur le rôle |
| Nom du produit (M0) | **AutoFindex** appliqué à l'interface et à la documentation vivante ([TASK-0226](tasks/TASK-0226-autofindex-name.md), PR 410) | Descriptions systemd à la prochaine requalification du publisher ; en-tête du collecteur avec accord du propriétaire |
| Sauvegarde | Quotidienne, restauration vérifiée chaque semaine (0217) | Copie hors du VPS : destination à choisir par le propriétaire |

Équipe : GPT-6.3 Astra remplace GPT-6.2 depuis le 14 décembre ([TEAM.md](../TEAM.md)). Quota Antigravity épuisé plusieurs fois le 14 décembre : les revues des PR 408, 409 et 411 ont été faites par Claude Opus 5.5 en dernier recours, l'auteur étant GPT-6.3.

## Collecte continue — 7 décembre 2026

[TASK-0222](tasks/TASK-0222-leparking-continuous-collection.md) prépare la collecte continue au palier de deux millions d’annonces actives, France puis Europe. Validation hors production et revue avant activation par le pilote.

Leboncoin masqué le 3 décembre 2026. Le catalogue membre ouvre directement Le Parking. Pour réactiver Leboncoin, définir le drapeau d’environnement `LEBONCOIN_CATALOGUE_ENABLED=1` pour le web et le lecteur privé, puis redémarrer les deux services. Les données restent en base.


7 décembre 2026 · [TASK-0221](tasks/TASK-0221-country-filter.md), filtre pays Le Parking, corrections de la revue 1 dans la PR 396 (favoris, recherche enregistrée, facette de 40 pays et procédure de 008). [Preuves et passation](../docs/validation/TASK-0221.md).

## Reprise par l'équipe T3 — 2 décembre 2026

Pilotage : Claude Opus 5.5. Lire d'abord la [révision de roadmap](../ROADMAP.md#révision-du-2-décembre-2026--reprise-par-léquipe-t3), l'[audit](../docs/audit/AUDIT-2026-12-02.md) et [ADR-0043](../docs/decisions/ADR-0043-leboncoin-stop-condition.md). Tout ce qui suit cette section est historique.

| Voie | Prochaine action | Responsable |
| --- | --- | --- |
| Identité et comptes | [TASK-0220](tasks/TASK-0220-access-requests.md), demande publique avec vérification de l’adresse et approbation par le propriétaire. [Corrections de revue 2](../docs/validation/TASK-0220.md#revue-2-et-corrections) et [R2-B1 avec main intégré](../docs/validation/TASK-0220.md#revue-2--r2-b1-et-intégration-de-main). Le tour de revue 3/3, le dernier, est à attribuer par le pilote. | Développement GPT-6.2 Astra, R2-B1 par Claude Opus 5.5 en repli |
| Référentiel Le Parking | [TASK-0216](tasks/TASK-0216-leparking-taxonomy.md) en revue dans la PR 379 pour les filtres AutoFind.tech | GPT-6.2 Astra (Codex direct VPS) |
| Infrastructure (0005/0005A) | Closes le 3 décembre ([ADR-0047](../docs/decisions/ADR-0047-close-image-admission.md)) : chaîne d'admission retirée, scan Trivy officiel hebdomadaire, images à jour. Base réelle déplacée le 4 décembre vers le projet dédié `autofind-prod` en PostgreSQL 17.12 ([trace](../docs/validation/TASK-0217-cutover.md), [exploitation](../docs/operations/CATALOG_DATABASE.md)). [TASK-0217](tasks/TASK-0217-real-data-runtime-protection.md) DONE : sauvegarde quotidienne et restauration vérifiée chaque semaine, en service depuis le 4 décembre. Reste la copie hors du VPS, destination à choisir par le propriétaire | Pilote Claude Opus 5.5 ; développement GPT-6.2 Astra |
| Voie Leboncoin | Laissée en l'état par décision du propriétaire du 2 décembre ; l'équipe T3 ne la modifie pas et ne la développe pas | Propriétaire |
| Analyse d'annonce (M1) | [TASK-0209](tasks/TASK-0209-listing-copilot.md) acceptée par le propriétaire et intégrée (PR 366), avec un risque résiduel documenté sur le prix. Ouverture membre en revue via [TASK-0223](tasks/TASK-0223-member-analyser.md). Suivi : intitulé perdu sur certaines suggestions, question « plusieurs valeurs » erronée, « manual » seul | Développement GPT-6.2 Astra (TEAM.md) |
| Coût réel (M2) | [TASK-0210](tasks/TASK-0210-registration-cost-engine.md) acceptée et intégrée (PR 367 et 368) : carte grise d'une voiture d'occasion déjà immatriculée en France métropolitaine. Suite : corridor Allemagne → France (import UE) | Développement GPT-6.2 Astra, revue Gemini 4 Carbon (TEAM.md) |
| Nom du produit | **AutoFindex**, décision du propriétaire du 2 décembre. Unifier Auto World, AutoFind et AutoFindex dans l'interface, les métadonnées et la documentation, en conservant les identifiants techniques (paquets `@auto-world/*`, dépôt, domaine) | Développement, tâche à ouvrir |
| Recette J0 (0199/0200) | Verdict d'utilisabilité sur téléphone | Propriétaire |

Le checkout principal `/home/autoworld/projects/auto-world` est en retard de 557 commits et contient du travail non commité du propriétaire : ne pas y développer, partir d'`origin/main` dans un worktree.

## Développement autonome — 30 novembre 2026

Instruction du propriétaire : développer les propositions approuvées. [Registre actif](../docs/product/BUYER_IMPLEMENTATION_2026-11-30.md), [contrat des premières tranches](../docs/decisions/ADR-0040-buyer-decision-first-slice.md). 0205 est intégré avec corrections de revue et preuves locales ; 0206 est en réalisation isolée. 0204 fournit le diagnostic synthétique corrigé ; 0208 est prêt pour la sauvegarde durable sous ADR-0041. Gates finaux intégrés/source/main et activation restent ouverts. Historique, suivi, recherche/import et clôtures de recette restent à traiter selon leurs dépendances.

## Priorité produit — révision du 30 novembre 2026

La [roadmap révisée](../ROADMAP.md) conserve meilleur achat, coût total d'import et couverture mondiale. L'[EPIC-001](epics/EPIC-001-buyer-decision.md) ordonne les jalons acheteur ; les nouveaux lots suivent les briefs de réalisation autorisés, sans acceptation automatique. [TASK-0204](tasks/TASK-0204-useful-inventory-baseline.md) fournit le protocole et la référence synthétique de stock utile ; corrections de revue et qualification en cours, stock réel non mesuré.

Le reçu de publication du 30 novembre à 19:51:37 UTC identifie `6dcc3e155cae350907ea7a0808b5db5f4cc54a78` comme catalogue installé. Les mentions antérieures de `815934c0` ci-dessous sont historiques. [Synthèse des preuves et limites](../docs/validation/ROADMAP-2026-11-30.md). Aucun nouveau contrôle de production n'a été exécuté pour cette révision documentaire.

- Voie recette : terminer 0200 (destination et backend dédiés), puis verdict 0199 ; 0005/0005A closes par ADR-0047 le 3 décembre.
- Voie catalogue : contrôle ciblé « Avec photos » de 0202 et rapprochement des preuves de 0203. Ne pas recréer le correctif ou republier uniquement à cause d'un ancien état de cette passation.
- Cadrage produit : protocole 0204, puis contrats recherche/rapprochement, dossier de coût et sélection durable selon l'epic. Aucun nouveau flux, calcul fiscal, abonnement ou déploiement n'est autorisé par ce cadrage.

## Checkpoints antérieurs conservés

Les paragraphes suivants conservent leurs preuves et limites datées ; leurs mentions de priorité ne remplacent pas la sélection ci-dessus. Les contrats et checkpoints acceptés restent obligatoires.

Le 30 novembre, le gestionnaire a refusé la préparation du catalogue membre `c1602aab` au contrôle du périmètre d’acquisition. Le catalogue sert `815934c0`. La préparation de `main@2e32f481` a également été refusée pour ce motif. [Reçu de PR354](https://github.com/CleMeY15/auto-world/pull/354#issuecomment-7276524642). [TASK-0203](tasks/TASK-0203-archive-catalogue.md) prépare la revue de l’archive complète avant construction. La recette synthétique de TASK-0200 attend toujours sa seconde destination. [Essais et limites](../docs/validation/catalogue-c1602aab.md).

Lot P1 accepté sur le prototype synthétique à `18f6ccd8` : [TASK-0198 — préserver les favoris modifiés pendant une confirmation](tasks/TASK-0198-confirmation-favoris.md). Les quatre workflows du push ont réussi dès la première tentative, avec 782 tests navigateur réussis et dix exclusions WebKit. [Checkpoint de livraison](https://github.com/CleMeY15/auto-world/pull/345#issuecomment-7260596561).

Livraison documentaire acceptée sur `main@d7bec8ec` : [TASK-0199 — essayer le parcours persistant](tasks/TASK-0199-recette-prototype.md). La [recette utilisateur](../docs/RECETTE_PROTOTYPE_V1.md) est disponible. L’essai utilisateur attend un accès à la révision du prototype qui accompagne le guide. [Checkpoint de livraison](https://github.com/CleMeY15/auto-world/pull/347#issuecomment-7261533295).

Pour les branches coordonnées en parallèle, le responsable a demandé le 28 novembre une validation locale plus légère. Pour un changement courant, vérifier le parcours modifié et la régression identifiée. Confier les suites générales aux contrôles GitHub existants. Approfondir localement lorsqu’un échec reste inexpliqué ou qu’une modification touche les sessions, les droits d’accès, l’intégrité des données ou une migration.

Le contrôle de la version en service du 30 novembre a réussi pour la recherche, la fiche, les deux photos et la révocation du compte de test. Un appel distinct avec le filtre « Avec photos » a donné HTTP 503. [TASK-0202](tasks/TASK-0202-filtre-photos.md) corrige le dépassement du délai reproduit en PostgreSQL isolé.

**À reprendre pour l’essai depuis un appareil** — [TASK-0200](tasks/TASK-0200-recette-privee.md) a livré le build et le routage privés sur `main@7f41d064`. Le paquet web a été restauré et vérifié sur un socket privé du VPS. [Reçu documentaire sur main](https://github.com/CleMeY15/auto-world/pull/350#issuecomment-7263080394). Le publisher du VPS exige une transaction administrée vers une seconde destination. [Mise en service et reprise](../docs/operations/PRIVATE_RECETTE.md) · [État de la qualification](../docs/validation/TASK-0200.md).

Dans la voie de développement isolée, [TASK-0201](tasks/TASK-0201-api-profil-web.md) a retrouvé les 1 000 publications après redémarrage de l’API. Le paquet web restauré a servi les deux A1 attendues sur son socket. Le lanceur est accepté sur `main@9fd6a25e`. [Acceptation de PR351](https://github.com/CleMeY15/auto-world/pull/351#issuecomment-7263710249). [Validation](../docs/validation/TASK-0201.md).

TASK-0152 est acceptée sur fixtures sur main `7c7874e9a595665a7455f02837841ff89c022c61` selon le [checkpoint final de PR298](https://github.com/CleMeY15/auto-world/pull/298). Les quatre jobs du push ont réussi au premier essai, avec 706 parcours navigateur réussis et dix exclusions existantes. La recette hébergée reste en attente.

Les branches suivantes prolongent ce checkpoint. Le coordinateur conserve la file des fusions et vérifie les résultats de chaque push sur main.

| Lot | Parcours ou responsabilité | Branche de livraison |
| --- | --- | --- |
| [TASK-0153](tasks/TASK-0153-member-search-link.md) | Partager une recherche appliquée | [PR 300](https://github.com/CleMeY15/auto-world/pull/300) |
| TASK-0154 | Partager une fiche membre | [PR 301](https://github.com/CleMeY15/auto-world/pull/301) |
| [TASK-0155](tasks/TASK-0155-private-catalog-ci.md) | Tester le catalogue privé dans la CI | [PR 299](https://github.com/CleMeY15/auto-world/pull/299) |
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

## Historique du 17 au 19 novembre

18 November 2026. [AWS CLI 2.41.0 diagnostic qualification](../docs/validation/TASK-0005-aws-cli-2.41.md) is in progress on the accepted PR252 documentation base. PR251 measured 159 upstream blocking occurrences, including 49 in AWS CLI 2.38.5. TASK-0005/0005A remain IN_PROGRESS.

Vérifiée le 17 novembre 2026 contre les checkpoints liés ci-dessous ; base initiale de TASK-0125 : `e3e8297cfb68540c3af4703b552e16e19ed39d4a`, puis intégration de main `c38c9c1a0e64f80c2170c00f4e87286e349b60c6`. Responsable de cette vue : propriétaire de la tâche qui la met à jour. **Vue dérivée et datée**, pas un moteur de sélection automatique ni une preuve de réussite du main actuel.

| Voie | État établi et source | Prochaine action |
| --- | --- | --- |
| Produit V1 synthétique | [TASK-0124](tasks/TASK-0124-results-sort.md) acceptée `DONE_FOR_V1_PROTOTYPE`, source `aa447e2427bd295a5b4c6533199ffbf56047b5ba`, main `f554c475b6748fb1b53281985588fab287c811ed`, [checkpoint PR235](https://github.com/CleMeY15/auto-world/pull/235#issuecomment-6745769896). Les anciens statuts pending sont historiques. | [TASK-0126](tasks/TASK-0126-loaded-listing-navigation.md), navigation dans les annonces déjà chargées, est en validation dans son arbre produit. |
| Processus de développement | [TASK-0125](tasks/TASK-0125-full-codex-workflow.md), mise en place autorisée ; **full Codex** pour tous les rôles. [Preuves et limites](../docs/validation/TASK-0125.md). | ACCEPTED_ON_MAIN selon le [corps de PR243](https://github.com/CleMeY15/auto-world/pull/243). Première entrée du [pilote](pilots/FULL_CODEX.md) ouverte pour TASK-0126. |
| Développement VPS | [PR240](https://github.com/CleMeY15/auto-world/pull/240) observée ouverte ; son auteur conserve la livraison et les preuves privées. | Ne pas modifier son checkout, ses processus ou ses validations. Disponibilité du VPS ne signifie pas acceptation de cette PR. |
| Infrastructure / qualification | [PR252 documentary MAIN_ACCEPTED](https://github.com/CleMeY15/auto-world/pull/252) on `9bbf4d23`. TASK-0005/0005A IN_PROGRESS; PR251 raw FAILED with 159 unwaived blockers. | [Bounded PostgreSQL/Gosu implementation and local tests](../docs/validation/TASK-0005-postgres-gosu-material-capture.md#implementation-and-local-verification) ready for independent source review. Parent coordinates original source/main evidence and protected delivery. AWS/upstream work has a separate owner. |

## Maintenance sécurité du17 novembre2026

Continuation infrastructure du 18 novembre : la livraison documentaire PR249 est
acceptée sur main `7c49d34d` par son
[checkpoint final](https://github.com/CleMeY15/auto-world/pull/249#issuecomment-6966235450),
après reprise qualité tentative 2 ; la tentative 1 annulée reste non acceptée.
Le [prérequis Gosu hors réseau](../docs/validation/TASK-0005-gosu-offline-inputs.md)
est désormais MAIN_ACCEPTED par PR250 sur0c2b3d6c, avec preuve native du
premier runtime non caché ; les pending antérieurs sont historiques.
Le plan suivant a reçu Architect WATCH sur révision0 puis Critic APPROVE sur
révision1 ; la livraison documentaire et les preuves natives restent distinctes.
PR251 a fusionné sur `f6fcd6ef` le 18 novembre à 08:28 UTC. Son audit
source sur `d8e92987` compte 159 blocages. Les 243 blocages historiques
concernent le main de PR250, `0c2b3d6c`. La livraison de PR252 attend
l’acceptation des preuves du main de PR251 par le responsable upstream.
Les entrées upstream plus bas décrivent les étapes antérieures à la fusion.


La [correction Picomatch](../docs/validation/picomatch-security-2026-11-17.md)
est acceptée sur main `32f5253c646cc1b77be6bdb090792079fcd22782`, livré par
[PR248](https://github.com/CleMeY15/auto-world/pull/248) : sept workflows
source puis sept workflows main réussis et preuves originales approuvées,
sans réduction du seuil d'audit. Cette maintenance reste hors cohorte produit.
[PR247](https://github.com/CleMeY15/auto-world/pull/247) intègre ce main pour
livrer les observations NexusLite ; ses cinq workflows source puis main et
leurs preuves originales sont désormais acceptés sur main `73ad4edd`.
Voir le [checkpoint final](../docs/validation/TASK-0005-nexus-observation.md#accepted-observation-delivery).
TASK-0005/0005A restent IN_PROGRESS ; aucune nouvelle opération Nexus/publisher,
admission ou activation du support n'est autorisée par cette livraison.

## Reprendre le travail

1. Lire `AGENTS.md`, `ROADMAP.md`, cette vue, la tâche, les contrats utiles et le [mode opératoire](../docs/DEVELOPMENT_WORKFLOW.md).
2. Vérifier branche, révision, état Git et propriétaire des ressources. Reconsulter les PR/checkpoints concernés avant de dépendre de leur état ; la date de cette vue n'assure pas sa fraîcheur.
3. En cas de contradiction, lire la décision finale et ses preuves. Si elles manquent, écrire « non établi » et résoudre la dépendance ; ne pas choisir le premier ou le dernier mot DONE d'un historique.
4. Mettre cette vue à jour après un changement vérifié, un transfert ou une livraison. Conserver les historiques dans les validations et le registre de livraison.

La tâche/DoD définit ce qui est exigé ; le checkpoint accepté prouve ce qui est livré. Cette vue ne peut déroger à aucun des deux. Prototype isolé, données fictives ; aucune admission d'image, collecte réelle, production ou publication publique.

## Voie upstream indépendante, 18 novembre 2026

À la demande explicite de l'utilisateur, [le lot OpenSearch3.9 reconstruit](../docs/validation/TASK-0005-upstream-20261118.md)
prépare une remédiation distincte de PR250 et de la rétention M3. PR250 est
fusionnée sur0c2b3d6c, intégrée dans cette branche ; ses gates main restent la
responsabilité du parent. Matrice originale243 conservée, revues séquentielles
Architect/Critic et comparaison JDK arrêtée réussies. Scans/CI du nouveau sujet,
revues originales et livraison restent requis ; aucune fusion concurrente de
main pendant l'acceptation parent, aucun TASK DONE/admission/support déduit.

## Checkpoint source upstream — 18 novembre 2026

[PR251](https://github.com/CleMeY15/auto-world/pull/251), implémentationadba7380,
possède les revues source/qualité/raw/managed indépendantes. Le nouveau sujet
OpenSearch corrige84occurrences RPM avec inventaires complets et mêmes bases ;
raw reste FAILED159, anciens243 historiques inchangés. Managed valide ses dix
phases et quatre cas runtime diagnostiques ; aucune admission/support/M3 déduite.
[Preuves et limites](../docs/validation/TASK-0005-upstream-20261118.md).
PR250 est MAIN_ACCEPTED sur0c2b3d6c ; le parent conserve le dossier M3.
Prochaine action de cette voie : livrer la documentation sans changement de
source exécutée, revue d'équivalence et gate qualité, fusion normale PR251,
puis workflows et revue du main exact. TASK-0005/A restent IN_PROGRESS.

## Préparation du site privé — 18 novembre 2026

[TASK-0130](tasks/TASK-0130-private-web.md) prépare le frontal nominatif d’autofind.tech sur une branche dédiée. [Preuves et limites](../docs/validation/TASK-0130.md). Le parent conserve la décision de livraison, le staging root, le certificat et les essais externes. PR240, PR260 et le runtime 3129 gardent leurs propriétaires.

Voie produit du 18 novembre, branche dédiée. [TASK-0132](tasks/TASK-0132-private-product-identity.md) applique la marque AutoFind aux écrans connectés. [Recette et aperçus](../docs/validation/TASK-0132.md) sur les branches intégrées. La [PR263](https://github.com/CleMeY15/auto-world/pull/263) attend la livraison coordonnée de ses dépendances.

Audit de l’accueil public : [TASK-0133, déblocages produit sur la frise](tasks/TASK-0133-frise-accueil.md), en validation. [Aperçus mobile et bureau](../docs/validation/TASK-0133.md).

## Dossier d’importation — 19 novembre 2026

[TASK-0134](tasks/TASK-0134-dossier-import.md) prépare le dossier d’un particulier qui importe une voiture d’occasion d’Allemagne en France. [Recette locale](../docs/validation/TASK-0134.md) et [PR267](https://github.com/CleMeY15/auto-world/pull/267). Les contrôles GitHub et l’installation sur le domaine sont suivis séparément. La frise de PR266 reste gérée dans sa branche.
