# Hygiène des images

Chaque lundi à 04 h 17 UTC et lors des changements du Compose ou du contrôle, GitHub Actions lit les digests de `infra/compose.json`. Le job refuse les références sans digest SHA-256. Trivy analyse la variante Linux amd64 de chaque image amont avec sa base de vulnérabilités à jour.

Le résumé par service compte les occurrences HIGH et CRITICAL, dont les CRITICAL avec correctif. L’artefact JSON indique le composant (`PkgName`), la vulnérabilité (`VulnerabilityID`), la version installée et la version corrigée (`FixedVersion`). Une CRITICAL avec correctif fait échouer la dernière étape. Les HIGH restent visibles, même sans correctif. Un échec de téléchargement ou d’analyse exige de consulter le journal avant de conclure sur l’image.

Au moins une fois par mois ou dès une alerte CRITICAL, vérifier la version publiée par l’amont, relever son digest et proposer sa mise à jour dans une PR ordinaire sur `infra/compose.json`. Indiquer l’ancien et le nouveau digest ainsi que les correctifs attendus. Vérifier le nouveau scan et le passage de `data-integration-diagnostic` avant fusion.

En cas de régression, rétablir le digest précédent par PR de revert, documenter toute alerte réintroduite et relancer les deux contrôles. Pour retirer le scan lui-même, réverter la PR qui l’introduit.
