# TASK-0164 — Classer les échecs S3 du prototype isolé

## Incident et périmètre

Le GET signé du brut restauré a échoué à la ligne 265 avec `infra_s3_request_failed` et `s3Failure: []`. La relecture locale ultérieure a réussi. La cause de cet échec reste inconnue. [Reçu GitHub](https://github.com/CleMeY15/auto-world/actions/runs/46172619387/artifacts/15274178396)

Responsable de réalisation : infrastructure données. Cette tâche dépend du jalon fonctionnel isolé de TASK-0005 sur main `dc7eb79e`. Elle porte sur le reçu d’intégration de la fondation données. [Contrat de la fondation](../../docs/decisions/ADR-0004-local-data-infrastructure.md) · [Périmètre du prototype](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md)

## Plan et critères d’acceptation

1. Conserver le code d’échec, les champs du reçu, le tableau de catégories et les six catégories existantes. Y distinguer objet absent, bucket absent, absence de précision sur une réponse 404, indisponibilité du service et erreur interne. Utiliser `unclassified` si aucun motif connu ne correspond.
2. Joindre uniquement le nom de l’opération issu de la liste fermée des sondes. Lire le code d’API dans le diagnostic de la CLI et publier uniquement sa catégorie prédéfinie. Les clés, URL, en-têtes, payloads et textes de commande ou de serveur restent privés. [Codes du serveur épinglé](https://github.com/seaweedfs/seaweedfs/blob/4.45/weed/s3api/s3err/s3api_errors.go) · [Format de la CLI épinglée](https://github.com/aws/aws-cli/blob/2.36.40/awscli/botocore/exceptions.py)
3. Vérifier sur entrées synthétiques les catégories nommées et numériques, le transport, les catégories historiques, le repli inconnu et la structure exacte d’un reçu d’échec. L’ordre des opérations, les critères de réussite et les tentatives restent ceux de la sonde existante.

## Validation locale et passation

- `node --test tests/data-infra-integration-receipt.test.mjs` — 2 tests ciblés.
- `pnpm exec eslint scripts/data-infra/integration.mjs scripts/data-infra/integration-receipt.mjs scripts/data-infra/probes.mjs tests/data-infra-integration-receipt.test.mjs --max-warnings=0` — lint ciblé.

La revue et l’acceptation de livraison relèvent du coordinateur. Le retour arrière consiste à révoquer le commit de diagnostic. Aucune migration de données.

Le diagnostic S3 de TASK-0164 est accepté sur le prototype synthétique à `main@2477b776`. Les sept workflows du push ont réussi dès la première tentative. La CI a exécuté les deux tests du classement S3. Les 17 phases données ont réussi, dont la relecture de l’objet restauré et la vérification de son SHA-256. Le reçu applicatif confirme zéro ligne perdue. [Tests du classement](https://github.com/CleMeY15/auto-world/actions/runs/46199030188/job/141146811140) · [Reçu des données](https://github.com/CleMeY15/auto-world/actions/runs/46199030112/artifacts/15285695023) · [PR 310](https://github.com/CleMeY15/auto-world/pull/310).
