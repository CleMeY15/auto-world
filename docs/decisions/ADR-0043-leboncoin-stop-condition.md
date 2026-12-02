# ADR-0043 — Voie Leboncoin hors du périmètre de l'équipe T3

Statut : **DÉCIDÉ par le propriétaire le 2 décembre 2026 : voie laissée de côté.** Le gel proposé par le pilotage n'est pas retenu. Le scraper, le catalogue membre Leboncoin et leurs services restent en l'état, sous la responsabilité du propriétaire, qui considère la collecte autorisée. L'équipe T3 ne les modifie pas et ne les développe pas. Les actions de retrait ci-dessous n'ont pas été retenues ; celles exécutées par erreur le 2 décembre ont été annulées le jour même.
Contexte : [audit du 2 décembre](../audit/AUDIT-2026-12-02.md#constat-bloquant--la-voie-leboncoin).

## Proposition initiale du pilotage (non retenue)

La source Leboncoin a un `legal_status` **non qualifié** : une autorisation existe sur papier, mais elle n'est ni signée ni vérifiée, et la méthode de collecte ne correspond pas à l'API qu'elle décrit. Conformément aux règles 3 et 4 d'[AGENTS.md](../../AGENTS.md) et à la condition d'arrêt de la [roadmap](../../ROADMAP.md#stop-conditions) (« droits incertains »), la voie est gelée :

1. Aucune collecte, automatique ou manuelle, n'est effectuée ou préparée sur leboncoin.fr.
2. Aucun agent ne développe, corrige, teste ni documente un code dont le but est de contourner une protection anti-robot, un contrôle d'accès ou une limite de débit d'un site tiers (falsification d'empreinte navigateur, rotation de proxies, génération de cookies, service de déblocage). Cette interdiction vaut pour toute source.
3. Le catalogue membre privé cesse de servir des annonces Leboncoin. Les fiches, photos référencées et liens sources ne sont plus exposés.
4. Les fichiers de collecte présents dans le checkout principal (`services/scraper/`, `docs/legal/`) ne sont pas commités. La pièce `leboncoin_authorization.html` (LB-ACC-2025-00847, valable jusqu'au 15 novembre 2027) n'est pas encore une preuve qualifiée : non signée, non vérifiée auprès de Leboncoin par un canal indépendant, et en décalage avec la méthode d'accès réelle (pages HTML via ScraperAPI au lieu de l'API promise).
5. `src_leboncoin_fr` reste désactivé. Il ne peut être réactivé que par un nouvel ADR qui joint un contrat ou une licence vérifiés directement auprès de Leboncoin (canal partenaires officiel), avec périmètre, durée, méthode d'accès (API ou flux, pas de contournement), affichage autorisé et procédure de retrait.

## Actions de mise en œuvre

| Action | Responsable | Réversible |
| --- | --- | --- |
| `systemctl --user disable --now autofind-rust-exports.timer` | Propriétaire (VPS) | Oui |
| Basculer le lecteur `/catalogue` du profil privé vers le catalogue synthétique, ou désactiver la route | Propriétaire, sur proposition d'une PR pilotée | Oui |
| Déplacer `services/scraper/` et `docs/legal/` du checkout principal vers une archive privée hors dépôt ; ne pas les pousser | Propriétaire | Oui |
| Décider de la conservation ou de la purge des tables `aw_acquisition_trial` et de leurs sauvegardes, après inventaire exact | Propriétaire | Purge : non |
| Retirer `connectors/leboncoin-spike/`, `services/private-catalog/` et `apps/web/src/app/catalogue/` de `main` | Pilotage, PR dédiée après les deux premières actions | Oui (revert) |

## Conséquences

- La valeur du produit ne peut plus attendre un inventaire collecté. La roadmap priorise un copilote qui fonctionne sur l'annonce apportée par l'acheteur ([TASK-0209](../../roadmap/tasks/TASK-0209-listing-copilot.md)) et des moteurs déterministes, en parallèle d'une acquisition d'offre sous contrat.
- L'accord Le Parking reste limité au test privé tel que documenté ; aucune extension n'est déduite.
- Les fixtures synthétiques et les contrats (registre, provenance, observations) restent la base de développement.

## Retour arrière

Revert de cet ADR uniquement sur présentation du contrat décrit au point 5, revu par le pilotage et par un relecteur indépendant.
