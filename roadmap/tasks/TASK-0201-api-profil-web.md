# TASK-0201 — Démarrer séparément la recherche du prototype web

P1 · `DONE_FOR_V1_PROTOTYPE` sur `main@9fd6a25e` · [acceptation de PR351](https://github.com/CleMeY15/auto-world/pull/351#issuecomment-7263710249) · voie V1 synthétique isolée. Responsable intégration Codex gpt-6.2-astra / ultra. Branche `feat/task-0201-api-profil-web` sur `68573722`. [Préparation TASK-0200](../../docs/validation/TASK-0200.md) · [profil persistant accepté](../../docs/PROTOTYPE_WEB.md) · [ADR-0028](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md).

Pour essayer le paquet web avec les données du guide, l’opérateur doit pouvoir lancer la recherche séparément. Le lanceur web actuel prend aussi le port de Next. Le lanceur de l’application seule utilise le profil de projection V1. La répétition de TASK-0200 a dû assembler le profil web séparément.

| Critère | Vérification |
| --- | --- |
| Une commande documentée démarre la véritable API du profil web sur le loopback 3211 et laisse le port 3111 à son propriétaire. | Lancer le processus avec 3111 déjà occupé par le test. Vérifier le catalogue et les lectures V2/V3, les 1 000 publications, puis les deux prix du guide. |
| Après SIGTERM et reprise du même projet, le jeu reste lisible sans nouveau chargement. | Vérifier le code d’arrêt, les références et les valeurs relues. Le propriétaire du 3111 reste utilisable. |
| Le lanceur complet conserve la supervision de Next et ses événements de disponibilité. | Tests de composition et de récupération existants, rejet des options incompatibles du nouveau mode avant préparation. Préserver les contrôles de profil, de port et d’exécution du prototype. |

Réalisation et revue en contextes Codex distincts. Réutiliser le cycle de vie de `runServer`, les migrations V2 et le profil synthétique de TASK-0119. L’intégration utilise un projet jetable dédié. Sur le VPS partagé, isoler le transport de test des ports utilisés par les autres projets. Aucun changement d’interface. La mise en service sur le domaine et les admissions du runtime se traitent dans le périmètre de TASK-0200. Coût inconnu. Après deux échecs identiques, réexaminer l’hypothèse. [Validation](../../docs/validation/TASK-0201.md).
