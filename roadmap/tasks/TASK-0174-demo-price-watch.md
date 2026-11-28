# TASK-0174 — Suivre le prix d’un favori fictif

**Responsable** — implémentation web, Codex GPT-6.2-astra, effort ultra. Branche dédiée issue de main 048e9109. Livraison en brouillon, intégration par le coordinateur.

**Dépendances** — parcours et lectures bornées [ADR-0016](../../docs/decisions/ADR-0016-synthetic-web-flow.md), première proposition [TASK-0133](TASK-0133-frise-accueil.md), preuves datées [TASK-0009](TASK-0009-observation-change-events.md) et [ADR-0018](../../docs/decisions/ADR-0018-observation-change-events.md). La carte présente les observations publiques ordonnées de la publication. Aucun événement interservice à produire.

**Flux et critères**
- Ouvrir Mes listes, choisir un seuil dans la devise du favori, le modifier ou arrêter. Expliquer la relecture et la perte au rechargement, au retrait ou à la fermeture.
- À partir de la dernière observation à l’activation, afficher un franchissement daté quand deux prix consécutifs comparables passent de ≥ seuil à < seuil. Un prix initial inférieur a son propre libellé. Un replay présente le même constat.
- Respecter égalité, précision monétaire, observations simultanées, données manquantes, fin de publication, échec et hors connexion. Arrêt disponible pendant une indisponibilité.
- Réutiliser les contrôles accessibles, les formats et la lecture des favoris. Garder les seuils uniquement en mémoire, hors URL, stockage persistant et télémétrie.

**Vérification ciblée** — cas limites unitaires, interaction clavier et navigateur avec le corpus description-baseline/delta à 16 500 EUR, relecture après activation, captures mobile et bureau. Suites générales et revue d’intégration avec PR314/315 au coordinateur.
