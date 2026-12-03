# TASK-0213 · Annonces Le Parking dans le catalogue membre

État proposé en revue. Développement GPT-6.2 Astra via Codex direct VPS. Pilotage Claude Opus 5.5.

L’acheteur connecté choisit Le Parking, filtre et parcourt les annonces, consulte la fiche puis ouvre le site vendeur. Le parcours couvre la galerie, l’absence de photo ou de résultats, le chargement, l’erreur et le retrait. Favoris, comparaison et recherches mémorisées utilisent la même identité que les liens de liste et de détail.

Le web et le lecteur dépendent du contrat SQL enrichi de TASK-0212 pour l’activation. Leur construction et leur qualification synthétique sont autonomes. TASK-0214 reste réservée au découpage de la collecte. La livraison exige une autorisation courante, le rôle de lecture restreint, des réponses Leboncoin identiques, des tests sur PostgreSQL isolé et les deux moteurs de navigateur. La recette hébergée relève du pilote après fusion.

[Architecture](../../docs/decisions/ADR-0046-private-catalog-leparking.md) · [Validation](../../docs/validation/TASK-0213-catalogue.md) · [Publication](../../docs/operations/PRIVATE_CATALOG_RELEASE.md#task-0213--activation-privée-de-le-parking)

Tour de corrections 1 livré pour nouvelle revue de la PR en brouillon. La migration 004 est un prérequis d’activation à appliquer avec le propriétaire du schéma après 001 et 002. Les mesures sur un million de listings, les contrôles du lecteur et le parcours navigateur figurent dans la fiche de validation.

Tour 2 livré pour arbitrage du pilote sur la PR en brouillon. Le banc final comprend 27 plans sous 300 ms sur un million d’annonces. Le propriétaire appliquera 004 après 003 et intégrera le rafraîchissement concurrent au cycle de scan avant activation. Les mesures de stockage et de rafraîchissement et les vérifications de reprise figurent dans la fiche de validation.
