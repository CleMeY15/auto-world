# ADR-0043 — Gel de la voie Leboncoin

Statut : **ACCEPTED**, actions réversibles exécutées avec l'accord du propriétaire, 2 décembre 2026.
Contexte : [audit du 2 décembre](../audit/AUDIT-2026-12-02.md#constat-bloquant--la-voie-leboncoin).

## Décision

La source Leboncoin a un `legal_status` **non établi**. Conformément aux règles 3 et 4 d'[AGENTS.md](../../AGENTS.md) et à la condition d'arrêt de la [roadmap](../../ROADMAP.md#stop-conditions) (« droits incertains »), la voie est gelée :

1. Aucune collecte, automatique ou manuelle, n'est effectuée ou préparée sur leboncoin.fr.
2. Aucun agent ne développe, corrige, teste ni documente un code dont le but est de contourner une protection anti-robot, un contrôle d'accès ou une limite de débit d'un site tiers (falsification d'empreinte navigateur, rotation de proxies, génération de cookies, service de déblocage). Cette interdiction vaut pour toute source.
3. Le catalogue membre privé cesse de servir des annonces Leboncoin. Les fiches, photos référencées et liens sources ne sont plus exposés.
4. Les fichiers de collecte présents dans le checkout principal (`services/scraper/`, `docs/legal/`) ne sont pas commités. La pièce `leboncoin_authorization.html` n'est pas une preuve de droit : elle est non vérifiée et expirée depuis le 15 janvier 2026.
5. `src_leboncoin_fr` reste désactivé. Il ne peut être réactivé que par un nouvel ADR qui joint un contrat ou une licence vérifiés directement auprès de Leboncoin (canal partenaires officiel), avec périmètre, durée, méthode d'accès (API ou flux, pas de contournement), affichage autorisé et procédure de retrait.

## Actions de mise en œuvre

État au 2 décembre 2026, après l'accord du propriétaire (« toutes les commandes en accès complet »).

| Action | Responsable | État |
| --- | --- | --- |
| Arrêter l'import utilisateur `autofind-rust-exports.timer` | Pilotage | **Fait** : désactivé et arrêté. Réversible : `systemctl --user enable --now autofind-rust-exports.timer` |
| Sortir `services/scraper/` et `docs/legal/` du checkout principal | Pilotage | **Fait** : déplacés dans `/home/autoworld/quarantine/leboncoin-20261202/` (mode 0700), retirés de l'index. Aucune collecte ne tournait (ni processus, ni minuteur, ni cron) |
| Couper l'exposition du catalogue membre | Pilotage | **Fait** de façon conservatoire : `aw-private-edge@online`, `aw-private-product` et `aw-private-auth` arrêtés avec la commande sudo déléguée. Le site privé ne répond plus. Réversible : `sudo systemctl start aw-private-edge@online.service` |
| Arrêter l'admission root `autofind-catalog-auto.timer` et le lecteur `aw-private-catalog.socket/.service` | Propriétaire (root) | À faire : `systemctl disable --now autofind-catalog-auto.timer aw-private-catalog.socket aw-private-catalog.service`. Sans ses exports, l'admission ne trouve déjà plus rien |
| Retirer l'admission et le justificatif installés dans `/etc/aw-private-web/` (`catalog-admission.json`, `catalog-authorization`, `src_leboncoin_fr.json`) | Propriétaire (root) | À faire, en les archivant plutôt qu'en les supprimant |
| Décider de la conservation ou de la purge des tables `aw_acquisition_trial` et de leurs sauvegardes, après inventaire exact | Propriétaire | À décider. Purge irréversible |
| Rendre le catalogue indépendant de la source, retirer `connectors/leboncoin-spike/` et le code spécifique, puis republier le site privé sur le corpus synthétique | Pilotage | [TASK-0210](../../roadmap/tasks/TASK-0210-source-agnostic-catalogue.md) |

## Conséquences

- La valeur du produit ne peut plus attendre un inventaire collecté. La roadmap priorise un copilote qui fonctionne sur l'annonce apportée par l'acheteur ([TASK-0209](../../roadmap/tasks/TASK-0209-listing-copilot.md)) et des moteurs déterministes, en parallèle d'une acquisition d'offre sous contrat.
- L'accord Le Parking reste limité au test privé tel que documenté ; aucune extension n'est déduite.
- Les fixtures synthétiques et les contrats (registre, provenance, observations) restent la base de développement.

## Retour arrière

Revert de cet ADR uniquement sur présentation du contrat décrit au point 5, revu par le pilotage et par un relecteur indépendant.
