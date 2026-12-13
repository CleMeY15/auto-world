# Pilote de développement full Codex

Statut : **en cours, 6 tâches produit inscrites**. Mise en place : [TASK-0125](../tasks/TASK-0125-full-codex-workflow.md). Coordination, réalisation, recherche et revue exclusivement Codex. Pilote manuel, sans nouveau fournisseur ni orchestration en arrière-plan.

## Entrée et déroulement

Après livraison de la mise en place, inscrire avant exécution les six prochaines tâches produit admissibles selon ROADMAP : type, risque, périmètre, propriétaire, dépendances acceptées et validation. Conserver priorité et dépendances ; pas de sélection des seuls succès. Garder échecs, abandons et blocages sans remplacement silencieux. TASK-0125 est une tâche de processus, pas une feature de cette cohorte ; son coût initial entre dans le bilan.

Comparer des tâches de nature comparable, séparer UI et frontières sensibles. Stabiliser modèles/efforts Codex, consigner les changements nécessaires. Les six tâches ne sont pas autorisées d'avance : chacune satisfait sa DoR. Bilan intermédiaire après trois entrées pour corriger la collecte ; bilan final après six entrées et fenêtre de qualité applicable. Ne pas paralléliser des tâches dépendantes pour accélérer l'échantillon.

| Entrée | Tâche / type / risque | Inscription / propriétaire | Validation / issue |
| --- | --- | --- | --- |
| 1 | [TASK-0126](../tasks/TASK-0126-loaded-listing-navigation.md), parcours UI, risque local | 18 novembre, propriétaire produit Codex gpt-6.2-astra / ultra | [Validation en cours](../../docs/validation/TASK-0126.md) |
| 2 | TASK-0127 · Accès à la recherche depuis l’accueil | 18 novembre, responsable propre au lot | [PR259](https://github.com/CleMeY15/auto-world/pull/259), livraison en cours |
| 3 | TASK-0128 · Lecture progressive des historiques | 18 novembre, responsable propre au lot | [PR258](https://github.com/CleMeY15/auto-world/pull/258), livraison en cours |
| 4 | TASK-0129 · Rapports liés au véhicule de l’annonce | 18 novembre, responsable propre au lot | [PR260](https://github.com/CleMeY15/auto-world/pull/260), livraison en cours |
| 5 | [TASK-0131 · Accueil AutoFind](../tasks/TASK-0131-beta-landing.md) | 18 novembre, propriétaire produit. Entrée rapprochée lors de TASK-0132, mesures initiales inconnues | [PR262](https://github.com/CleMeY15/auto-world/pull/262), validation source |
| 6 | [TASK-0132 · Identité du produit connecté](../tasks/TASK-0132-private-product-identity.md) | 18 novembre, propriétaire produit Codex gpt-6.2-astra / ultra | [Recette](../../docs/validation/TASK-0132.md), en cours |

Direction du propriétaire, 18 novembre 2026 : jusqu’à quatre lots produit indépendants en parallèle avec arbres dédiés, fusions séquentielles et vérification du main. Présenter tôt le rendu mobile/bureau et le parcours à essayer. Privilégier les tests locaux ciblés ; la CI porte la suite exhaustive. Le risque de régression guide les vérifications supplémentaires, notamment à texte agrandi. Choisir le modèle Codex et l’effort par intervention et consigner les escalades. La voie produit reste limitée au prototype synthétique ADR-0028.

## Mesures et décision

7 décembre 2026. [TASK-0222 — collecte continue Le Parking](../../docs/validation/TASK-0222.md), hors cohorte initiale. Développement GPT-6.2 Astra, Codex direct VPS, effort très élevé. Revue indépendante attendue. Coût et temps humain inconnus.

8 décembre 2026. TASK-0222, corrections de la revue 1 (Gemini 4 Neon) : développement par Claude Opus 5.5 en repli d'Astra, limite d'usage Codex atteinte. Cette étape sort du mode Codex du pilote. Coût et temps humain inconnus.

29 novembre 2026. [TASK-0201 — démarrage séparé de l’API du profil web](../../docs/validation/TASK-0201.md), CLI de développement et cycle de vie des ressources. Coordination, réalisation et revue indépendante Codex gpt-6.2-astra / ultra. Coûts et temps humain inconnus.

29 novembre 2026. [TASK-0200 — accès de recette privé](../../docs/validation/TASK-0200.md), coordination et mise en œuvre Codex gpt-6.2-astra / ultra. La revue couvre le build, la frontière de session et le chemin du catalogue membre. Coût et temps humain inconnus.

Données détaillées dans chaque [validation](../../docs/validation/TEMPLATE.md), pas un deuxième journal. Mesurer délai jusqu'à acceptation, corrections après première présentation, défauts avant/après celle-ci, critères démontrés, temps humain et coût total observable. Des durées de contrôles individuels ne constituent pas un délai de livraison. Un RED attendu n'est pas un rejet de première présentation.

Le taux de première présentation acceptable porte sur les propositions complètes examinées indépendamment, sans correction requise. Rapporter aussi les entrées bloquées/abandonnées/non présentées. Examiner les défauts sept jours après acceptation ; une fenêtre non échue ou non suivie reste `incomplete`/`unknown`, pas « zéro défaut ».

Coût total : agents + CI + temps humain, avec source/unité ; inclure cadrage, orchestration, revue, collecte et mise en place. Séparer initial/récurrent et abonnements. Sans tarif effectif, rapporter les tokens/durées/quotas disponibles sans fabriquer d'euros. Sans données comparables : **économie non établie**.

Tolérances initiales : aucune suppression de gate, aucune acceptation sur preuve absente/mauvaise révision, aucun défaut bloquant introduit par le processus. Pas de succès économique si le coût total observé augmente. Ne pas conserver un gain de vitesse dégradant coût, reprises ou qualité au-delà de l'incertitude documentée ; sans incertitude quantifiée, aucune tolérance numérique présumée. Tout autre arbitrage est explicite avant de modifier le protocole. Évaluer les indicateurs ensemble : conserver si un bénéfice observable respecte ces limites, sinon simplifier ou poursuivre la mesure.

Une petite cohorte ne prouve ni causalité ni supériorité d'un modèle. Si l'historique est insuffisant, collecter une référence prospective full Codex avec réglages stables ; comparer un changement suivant à périmètre comparable. Ne pas attribuer rétroactivement les anciens runs à cette organisation.

## Référence historique partielle

| Tâche | Reprises documentées, déjà corrigées | Source |
| --- | --- | --- |
| TASK-0121 | Prérequis build/import, curseur invalide et preuves dupliquées ; présentation mobile retravaillée | [Validation](../../docs/validation/TASK-0121.md) |
| TASK-0122 | Ordre canonique de fixture, attentes de texte périmées | [Validation](../../docs/validation/TASK-0122.md) |
| TASK-0123 | Clone modifié pendant contrôles, défaut visuel à texte agrandi | [Validation](../../docs/validation/TASK-0123.md) |
| TASK-0124 | Libellé tronqué puis régression du budget des dates en comparaison | [Validation](../../docs/validation/TASK-0124.md) |

Coût, tokens, temps humain, délai global, première présentation et suivi systématique à sept jours : **unknown**. Cette référence justifie des recettes et contrôles précoces, pas un taux d'économies.

## Amélioration et arrêt

Une reprise récurrente améliore une recette, fixture, composant ou régression utile. N'automatiser collecte, caches ou routage de modèles que si un coût répété est mesuré et une tâche distincte peut prouver le bénéfice. Aucun changement de fournisseur prévu. Pour arrêter : conserver entrées/preuves, noter la raison et reprendre les contrats/commandes existants ; aucun effacement des échecs.

Maintenance du17 novembre2026 : [correction Picomatch](../../docs/validation/picomatch-security-2026-11-17.md)
hors cohorte des six tâches produit ; Codex gpt-6-astra/ultra, un spécialiste
implémentant distinct, revue finale indépendante encore requise. Coûts et gains
non mesurés ; aucune entrée produit consommée.

Infrastructure du 17 novembre 2026 : [PR247 acceptée](https://github.com/CleMeY15/auto-world/pull/247#issuecomment-6964012598), puis
[réconciliation documentaire et mesures M3](../../docs/validation/TASK-0005-retention-checkpoint.md),
hors cohorte produit. Coordinateur, recherche et revues en contextes Codex
gpt-6-astra/ultra distincts ; coûts, tokens et gains unknown. Aucune entrée produit
consommée, aucun nouveau résultat opérationnel ni suivi à sept jours revendiqué.

Infrastructure du18novembre2026 : [remédiation upstream indépendante](../../docs/validation/TASK-0005-upstream-20261118.md),
hors cohorte produit. Responsable, deux recherches et revues Architect/Critic en
contextes Codex gpt-6-astra/ultra hérités ; coût/tokens/gains unknown. V1 de plan
rejetée pour contrôle JDK manquant, V2 approuvée ; premier préflight arrêté sur
identité locale Docker29, second corrigé avec preuve JDK identique. Aucun gain ni
acceptation finale revendiqué, aucune entrée produit consommée.

Suite de la voie upstream18novembre : sourceadba7380 et originaux raw/qualité/
managed approuvés par contextes indépendants,84occurrences RPM corrigées sur le
nouveau sujet,159restantes. Les reprises locales umask/tmpfs/chemin de socket
sont conservées ; préparation environnement seulement, assertions inchangées.
La documentation finale et le main restent à livrer. Modèle/effort inchangés,
coûts/tokens/gains unknown, hors cohorte produit.

Infrastructure preparation,18 November2026: [PostgreSQL/Gosu dossier](../../docs/validation/TASK-0005-postgres-gosu-material-capture.md),
outside product cohort; unique author Codex gpt-6-astra/ultra, inherited settings
recorded before work. Architect WATCH on revision0; parent clarified N1–N3
in revision1, then distinct Critic APPROVE on that exact plan. Parent revision2
clarifies C1 (existing trace repetitions/interleavings) and delivery state only.
Each verdict keeps its exact scope; source/main documentary acceptance pending.
Costs/tokens/human time unknown, no measured savings or product entry consumed.

18 November, PostgreSQL/Gosu capture implementation after PR252 documentary
acceptance: sole Codex gpt-6.2-astra / ultra implementer; [scope, checks and
handoff](../../docs/validation/TASK-0005-postgres-gosu-material-capture.md#implementation-brief--18-november-2026).
Infrastructure maintenance outside product cohort; independent delivery review
pending, cost/tokens/human effort unknown.

18 November infrastructure observation. The [AWS CLI diagnostic](../../docs/validation/TASK-0005-aws-cli-2.41.md) uses Codex gpt-6.2-astra / ultra for implementation, ordered plan reviews and delivery. The implementation worktrees are isolated. This infrastructure increment is outside the product cohort. Cost and active human time are unknown.

28 novembre 2026. [TASK-0151, favoris du catalogue membre](../../docs/validation/TASK-0151.md) : présentation locale sur aa5a3f94 à 13:44 UTC après vérification de la frontière de session et des pixels mobile/bureau. Réalisation Codex gpt-6.2-astra / ultra, revue indépendante attribuée au coordinateur. Acceptations source/main attendues.

28 novembre 2026. [TASK-0152, pagination membre](../../docs/validation/TASK-0152.md), Codex gpt-6.2-astra / ultra. La recette privée sur 1c7ad839 a révélé le besoin d’un rendu HTML explicite sans JavaScript. Après correction, quatre configurations et les deux parcours sans JavaScript passent. Revue et décision de livraison attribuées au coordinateur. Coûts inconnus.

29 novembre 2026. [TASK-0198, confirmation des favoris entre onglets](../../docs/validation/TASK-0198.md). Codex gpt-6.2-astra / ultra. Mesures et décision de livraison dans la validation.

29 novembre 2026. [TASK-0199, recette utilisateur du prototype persistant](../../docs/validation/TASK-0199.md). Lot documentaire, Codex gpt-6.2-astra / ultra. Coût et temps humain inconnus.

## Révision produit du 30 novembre 2026

Révision documentaire hors cohorte des six tâches : [roadmap et benchmark](../../docs/validation/ROADMAP-2026-11-30.md), à la demande du propriétaire. Responsable/rédaction Codex gpt-6-astra/ultra, recherche de références gpt-6.2-sol/high, analyse des dépendances gpt-6.2-astra/high ; deux contextes distincts ont relu le diff en lecture seule. Les corrections portent sur le périmètre de recette, les dénominateurs de mesure, les dépendances Trust/Deal et la précision d’une source. Aucun gain de délai/coût ni résultat produit mesuré ; coûts et temps humain inconnus. La recette 0200/0199 reste ouverte, 0204 est un cadrage DRAFT ; aucune tâche de la cohorte n’est remplacée.

30 novembre 2026, développement acheteur autorisé. [Registre](../../docs/product/BUYER_IMPLEMENTATION_2026-11-30.md), lots 0205/0206 prêts pour réalisation isolée et revue distincte. Coordination Codex gpt-6-astra/ultra ; analyse des contrats gpt-6.2-astra/high et inventaire des tests gpt-6.2-sol/high, sans écriture. Les exécutants relèvent leurs paramètres effectifs au démarrage. Début de cadrage 21:14 UTC ; première proposition complète non présentée, acceptation non acquise, temps humain/coûts/économies unknown. Ces lots ne remplacent pas la cohorte initiale et restent suivis séparément.

30 novembre, suite du développement acheteur : 0205 intégré à c95fe9cd, corrections fenêtre visible/empty/premier pageshow à aa22691b ; revues gpt-6.2-astra/high, reproductions RED et reprises conservées dans la validation. 0204 réalisé à d7a5230b puis corrigé à 40c027d4 après revue gpt-6.2-sol/high ; neuf tests, stock réel non mesuré. Préparation 0208 : analyse identité/migration par contexte gpt-6.2-astra/high en lecture seule ; réalisation prévue gpt-6.2-astra/high. Coordination gpt-6-astra/ultra, coûts et gains unknown ; aucune acceptation globale revendiquée.

7 décembre 2026. [TASK-0223](../../docs/validation/TASK-0223.md), ouverture de l’analyse d’annonce au catalogue membre. Développement GPT-6.2 Astra, effort élevé, sur mandat direct du pilote. Revue indépendante à venir. Coût et temps humain inconnus.

7 décembre 2026. [TASK-0221](../../docs/validation/TASK-0221.md), catalogue réel, voie complète. Implémentation GPT-6.2 Astra / très élevé sur VPS. La revue 1 par Gemini 4 Carbon a identifié deux parcours bloquants, une procédure de publication à compléter et deux suggestions. Les cinq points sont traités dans la PR 396 et attendent une nouvelle revue. Temps humain, consommation et coûts inconnus.

7 décembre 2026. [TASK-0220](../tasks/TASK-0220-access-requests.md), voie complète identité, Codex direct VPS / GPT-6.2 Astra / xhigh. Développement isolé, revue attribuée au pilote, coût et temps humain inconnus.

8 décembre 2026. TASK-0220, revue 2 de Claude Opus 5.5 en repli, corrections par GPT-6.2 Astra, Codex direct VPS, xhigh. [Candidat et contrôles](../../docs/validation/TASK-0220.md#revue-2-et-corrections). Dernière revue à attribuer.

8 décembre 2026. TASK-0220, R2-B1 et intégration de `origin/main@f356b8dc`. Développement Claude Opus 5.5 via Claude Code, effort élevé, en repli de GPT-6.2 Astra (quota épuisé). [Empreintes et banc](../../docs/validation/TASK-0220.md#revue-2--r2-b1-et-intégration-de-main). Le dernier tour de revue revient à un relecteur hors famille Claude. Coût et temps humain inconnus.
