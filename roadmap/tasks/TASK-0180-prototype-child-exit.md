# TASK-0180 — Arrêter le prototype persistant si son enfant web disparaît

P1 · Fiabilité du runtime · Responsable de réalisation : infrastructure du prototype. Dépend de la composition persistante de TASK-0106 et TASK-0119, livrée sur main. Base de réalisation `2477b776`. Périmètre synthétique local défini par [ADR-0028](../../docs/decisions/ADR-0028-v1-prototype-functional-gate.md) et le [runbook](../../docs/PROTOTYPE_WEB.md).

## Défaut et critères de réception

Après `prototype_application_ready`, la fin de l’enfant Next.js laissait le contrôleur bloqué sur le prochain signal et le projet en marche.

- À partir du lancement de l’enfant possédé, retenir son événement terminal et le transmettre à l’attente normale de `runServer`. Une sortie spontanée après readiness déclenche le diagnostic fixe `prototype_web_unexpected_exit` et un échec CLI.
- Réutiliser la récupération protégée. Fermer l’application et ses clients, puis arrêter une seule fois les services sous le verrou du projet. Un arrêt volontaire reste idempotent. Préserver les codes 130/143, le traitement avant readiness et le fonctionnement API seule.
- Vérifier la régression avec une vraie fin de processus, y compris en concurrence avec l’annulation. Vérifier la reprise par `--project` sans reseed et la conservation des données dans un projet distinct. Confirmer la fermeture effective de l’enfant si l’envoi d’un signal échoue.

## Passation

[Preuve locale, limites et retour arrière](../../docs/validation/TASK-0180.md). Revue indépendante et décision de livraison au coordinateur.
