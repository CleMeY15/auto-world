# ADR-0047 — Clore TASK-0005/0005A et remplacer l'admission d'images par une hygiène proportionnée

Statut : décision du propriétaire du 3 décembre 2026 (« Clore et remplacer »), rédigée par le pilote Claude Opus 5.5. Revue indépendante requise avant fusion.
Remplace : [ADR-0007](ADR-0007-private-image-admission.md), [ADR-0008](ADR-0008-seaweed-s3-derivative-profile.md), [ADR-0009](ADR-0009-private-runtime-evidence-fd-handoff.md) et la qualification différée de [ADR-0027](ADR-0027-functional-development-security-deferral.md) et [ADR-0028](ADR-0028-v1-prototype-functional-gate.md) pour la partie images et scanner. [ADR-0006](ADR-0006-public-attestation-canary.md), [ADR-0011](ADR-0011-postgres-admission-runtime.md), [ADR-0015](ADR-0015-gosu-compiler-derivative.md) et [ADR-0026](ADR-0026-data-foundation-managed-tools.md) deviennent historiques.

## Contexte

**TASK-0005** devait fournir PostgreSQL, OpenSearch, Redis et un stockage S3 reproductibles, avec cycle de vie testé. Son objectif fonctionnel est atteint depuis [PR222](https://github.com/CleMeY15/auto-world/pull/222#issuecomment-6656692551) : dix-sept phases d'intégration réussies sur conteneurs réels. Le prototype, puis le catalogue privé, s'appuient dessus depuis novembre. Seul l'audit d'images restait ouvert, rattaché à TASK-0005A.

**TASK-0005A** devait produire un scanner Trivy recompilé depuis les sources, des audits par digest exact, puis une admission d'images privées sur GHCR avec attestation, contrôle des consommateurs et rétention des preuves pendant la durée de support plus 365 jours. En trois mois, elle a produit plus de 450 fichiers de scripts, tests et infrastructure (environ 630 avec les fixtures), 36 des 45 workflows du dépôt et environ 120 fiches de validation. **Aucune image privée n'est entrée en service.** Seule la génération 3 de l'image PostgreSQL a été marquée `ACTIVE` dans l’inventaire d’admission ([PR141](https://github.com/CleMeY15/auto-world/pull/141), 7 octobre 2026). Son unique contrôle en runtime supporté a échoué dès la création du conteneur ([SQL_CHECK](../validation/TASK-0005A-POSTGRES-SUPPORTED-SQL-CHECK.md)), et les générations 4 à 6, comme les autres services, sont restées en attente. Son critère « toute vulnérabilité HIGH corrigeable fait échouer » n'a jamais été satisfait par les images amont : 243 blocages sur le main de PR250, 159 sur la source de PR251 (18 novembre), puis 110 sur les cinq images au main de PR253, dont une CRITICAL ([mesure](../validation/TASK-0005-opensearch-3.10.md)). Pour le satisfaire, il faudrait reconstruire et maintenir nous-mêmes ces logiciels. Les cinq PR brouillons de cette voie ont été fermées le 3 décembre.

**L'exposition réelle a changé.** ADR-0028 imposait de reprendre la qualification « avant toute donnée réelle ou exploitation ». Ce seuil est franchi : le catalogue privé d'autofind.tech sert des annonces réelles lues dans PostgreSQL. Le risque principal constaté n'est pas une vulnérabilité d'image, mais la durabilité de ces données (voir [TASK-0217](../../roadmap/tasks/TASK-0217-real-data-runtime-protection.md)).

## Décision

1. **TASK-0005 est DONE sur son périmètre fonctionnel.** Les critères d'acceptation de la fiche sont couverts par PR222 et par l'exploitation du prototype. Le critère « audit des conteneurs » est remplacé par le point 3.
2. **TASK-0005A est abandonnée**, y compris l'activation historique de la génération 3 PostgreSQL et son suivi. Le scanner recompilé, l'admission GHCR, l'attestation, les dérivés Gosu et SeaweedFS, les copies et la rétention privées ne sont plus des exigences. Leurs workflows, scripts, tests et matériaux sont retirés du dépôt. L'historique Git et les fiches de validation conservent les preuves. Aucun résultat n'est réécrit en réussite : les constats restent ceux qui ont été mesurés.
3. **Hygiène proportionnée des images**, pour toutes les images épinglées dans `infra/compose.json` et `infra/images.json` (cinq aujourd'hui, dont `amazon/aws-cli` utilisée par les sondes), et pour tout fichier Compose de production ajouté plus tard :
   - images officielles amont épinglées par digest, services exposés seulement sur loopback ;
   - scan par la release officielle de Trivy, version épinglée et somme de contrôle vérifiée, chaque semaine et à chaque modification de ces fichiers ;
   - pour chaque digest, après validation du fichier d'exceptions, `trivy image --scanners vuln --severity CRITICAL --ignore-unfixed --exit-code 1` fait échouer le contrôle : une vulnérabilité CRITICAL dont un correctif existe pour le paquet ou le binaire concerné bloque. Trivy renvoyant 0 par défaut, `--exit-code 1` est obligatoire. Un second passage non bloquant (`--severity HIGH,CRITICAL`, sans `--exit-code`) produit le rapport des HIGH ;
   - une exception n'est admise que dans un fichier d'exceptions versionné, une ligne par CVE, avec motif, expiration à 30 jours au plus et preuve que la dernière image officielle publiée embarque encore le composant vulnérable. Une exception expirée fait échouer le contrôle ;
   - vérification mensuelle des publications amont ; mise à jour du digest par PR ordinaire dès qu'une nouvelle version est disponible, ou immédiatement sur alerte CRITICAL corrigée en amont. Les tests d'intégration existants servent de garde-fou.
4. **Les données réelles relèvent de leur propre exploitation.** Sauvegarde, restauration et séparation du projet de test sont traitées par TASK-0217. Chaque action de production y attend l'accord explicite du propriétaire.

## Conséquences

- La CI perd environ 36 workflows, dont la plupart ne se déclenchaient plus. Les contrôles fonctionnels sont conservés : `ci`, `tooling-compatibility`, `data-integration-diagnostic`, `prototype-*`, `private-catalog-browser` et `autofind-rust-export`.
- Une image amont peut contenir des vulnérabilités HIGH connues sans correctif. Ce risque est accepté pour un service privé sur un seul hôte, avec ports loopback. Il sera réévalué avant toute ouverture publique, tout environnement à plusieurs hôtes ou toute publication de nos propres images.
- Les règles qui demeurent sont inchangées : secrets hors de Git, exécution non root, identités d'image immuables, nettoyage borné, audit des dépendances JavaScript par `pnpm run audit:dependencies`.

## Retour arrière

Revenir sur cette décision ne demande qu'un revert des PR de clôture : les fichiers retirés reviennent avec leur historique. Les résultats passés ne sont pas recalculés. Aucune donnée, image ou ressource GHCR n'est supprimée par cette décision.
