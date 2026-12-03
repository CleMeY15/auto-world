# Qualification intégrée acheteur — 30 novembre 2026

Périmètre : 0204, 0205, 0206 et 0208, source `437386cc` et corrections de revue du parent. Auteur unique Codex gpt-6-astra/ultra. Historique 0207 encore séparé. Aucune publication ou acceptation globale.

Dernier index applicatif : `dafffb50e0a9eeee235e108ab19a7d248b33b2ff` ; dernier index de recette : `fad25aee08233e1076a17ba40749b6a10b404002`. Ce dernier ne change que le placement d’une séquence dans le test de comparaison. Index figés avant/après chaque chaîne, aucune dérive de travail. Commandes sérialisées, services propres et données synthétiques.

| Contrôle | Résultat et portée |
| --- | --- |
| Lint/types/tests/build globaux | Réussis avant la correction mixte focus/visibilité ; 3 535 tests racine réussis, 123 exclusions existantes, packages Turbo réussis. Build normal et privé réussis. |
| Requalification web après corrections | Lint, types, 249 tests sans exclusion, build privé réussis ; lint repris après correction du banc. |
| HTTPS membre | Paquet installé, assets vérifiés, Django deux workers + nginx + Next. Chromium/WebKit mobile et bureau réussis, A1/A2/B, redémarrage, CSRF réel, réponses perdues, transferts, reprise et isolement. |
| Catalogue intégré, mode bibliothèque désactivé | 98 contrôles, 48 échantillons de performance ; budget et comparaison inclus dans la commande par défaut, deux moteurs/deux tailles, 320 px/200 %, axe et retour contextualisé. |
| Recherches locales | Parcours dédié réussi avant correction focus ; mode local distinct du compte. |
| Secrets et dépendances | Secretlint et audit réussis sur l’index précédent `96c1ee19`. Contrôle secrets final documenté dans la livraison de la PR. |
| Suite UI générale locale | Aucun test démarré : port 3210 occupé par un service préexistant, conservé intact. Chromium/WebKit de la CI restent obligatoires sur la source intégrée. |

Preuves brutes protégées : [index initial](/home/autoworld/.buyer-delivery-20261130-9y6z5j26/results.json), [reprise après revue](/home/autoworld/.buyer-delivery-20261130-9y6z5j26/focus-fix/results.json), [contrôles catalogue](/home/autoworld/.buyer-delivery-20261130-9y6z5j26/focus-fix/catalogue-prive/checks.json). Ces sorties locales ignorées ne remplacent pas les artefacts CI. Captures inspectées : [transfert agrandi](/home/autoworld/.buyer-delivery-20261130-9y6z5j26/focus-fix/member-library/chromium-desktop-transfer-320-200.png), [comparaison bureau](/home/autoworld/.buyer-delivery-20261130-9y6z5j26/focus-fix/catalogue-prive/webkit-desktop-direct-comparison.png). Les tests versionnés permettent de les reproduire.

## Incidents conservés

Le premier test global utilisait un TMPDIR dont un parent était inscriptible par le groupe, puis un chemin Unix trop long. Le TMPDIR propre `/home/autoworld/.bv-hfnf79hf` a corrigé l’environnement ; aucun contrôle de sécurité affaibli. Seuls les modes des fichiers de preuves suivis lus par les contrôles et du checkout ont été resserrés, sans modification de contenu ou de répertoire partagé. Le test global a ensuite réussi.

Le lancement Playwright général a nettoyé `apps/web/test-results` avant d’échouer au démarrage sur le port occupé. Les premiers journaux ont donc disparu ; leurs résultats ci-dessus étaient observés dans les sorties outils, pas récupérés artificiellement. Les captures privées et contrôles sensibles ont été régénérés, les nouveaux journaux sont conservés hors de ce répertoire nettoyable. Un lancement HTTPS de reprise avait omis le chemin nginx ; relance explicite après diagnostic. Le scénario mixte du comparateur avait d’abord été ajouté à l’aide de masquage simple : replacé après blur réel, puis matrice complète réussie. Aucun seuil retiré.

## Livraison restante

PR documentaires/produit empilées 357–361 et bibliothèque séparée, sans fusion ni publication. Les gates source/main de l’ensemble restent requis. Le publisher actuel admet uniquement la précédente source ; une transaction revue doit installer l’autorité complète et ses migrations, puis qualifier sauvegardes et rollback sur la base courante. Le mode désactivé ne rend pas les nouvelles dépendances de l’autorité compatibles avec un ancien paquet. 0207 ajoutera lecteur/SQL/droits/web dans sa propre tranche. La production connue reste `6dcc3e15`.

## Prolongement par l’historique 0207

Après la bibliothèque `1ce0b312`, intégration de l’historique à `a5ffd206`, puis corrections des revues sur l’index `e009c48e9c487f885fc7083cee9f2648672ba7d3`. La [validation 0207](TASK-0207.md) fait autorité pour cette étape : 251 tests web, huit lecteur, PostgreSQL, HTTPS réel bibliothèque + historique et 106 contrôles catalogue par défaut, 52 échantillons. Source/main et publication non acquis. L’étape précédente reste documentée ci-dessus sans remplacer ses preuves.
