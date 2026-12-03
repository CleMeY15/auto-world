# Hygiène des images

Chaque lundi à 04 h 17 UTC et lors des changements d’inventaire, d’exceptions ou du contrôle, GitHub Actions lit l’union des références de `infra/compose.json` et de `infra/images.json`, dont Amazon AWS CLI utilisé par les sondes. Chaque référence distincte est scannée au digest du manifeste. Le job refuse les références sans digest SHA-256. Trivy analyse la variante Linux amd64 de chaque image amont avec sa base de vulnérabilités à jour.

Le résumé par service compte les occurrences HIGH et CRITICAL, dont les CRITICAL avec correctif. L’artefact JSON indique le composant (`PkgName`), la vulnérabilité (`VulnerabilityID`), la version installée et la version corrigée (`FixedVersion`). Une CRITICAL dont le paquet ou le binaire interne a un correctif publié fait échouer la dernière étape. Les HIGH restent visibles, même sans correctif. Un échec de téléchargement ou d’analyse exige de consulter le journal avant de conclure sur l’image.

Le pilote peut proposer une exception dans `infra/trivyignore`. Chaque ligne suit le format `CVE-AAAA-NNNN image@sha256:<digest> exp:AAAA-MM-JJ proof:<URL-HTTPS> reason:<motif>`. La preuve doit identifier la dernière image officielle publiée et montrer que son composant reste vulnérable. La revue de PR vérifie cette preuve. L’exception porte uniquement sur ce digest et sur le seuil bloquant. Le JSON et le résumé conservent tous les constats. Le contrôle refuse toute échéance dépassant 30 jours et échoue dès 00 h UTC à la date d’expiration.

Vérifier les publications amont chaque mois. Dès qu’une version est disponible, proposer son digest par PR ordinaire dans `infra/images.json` et, pour les services concernés, dans `infra/compose.json`. Agir immédiatement si l’amont corrige une alerte CRITICAL. Indiquer l’ancien et le nouveau digest ainsi que les correctifs attendus. Vérifier le nouveau scan et le passage de `data-integration-diagnostic` avant fusion.

En cas de régression, rétablir le digest précédent par PR de revert, documenter toute alerte réintroduite et relancer les deux contrôles. Pour retirer le scan lui-même, réverter la PR qui l’introduit.
