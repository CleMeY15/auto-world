# TASK-0170 — Changer de marque au clavier sans JavaScript

P1 · Web catalogue membre · Base `b476e783`. Le parcours HTML et les règles de pagination de [TASK-0152](TASK-0152-catalogue-pagination.md) sont acceptés sur fixtures. Le contrat de lecture reste celui de [l’ADR-0037](../../docs/decisions/ADR-0037-private-postgres-catalog.md).

Sur la liste paginée Peugeot / 208, pouvoir appliquer Renault seule, affiner avec Clio puis choisir toutes les marques au clavier. Chaque soumission repart au début avec la recherche, le tri, la limite, le mode HTML et les filtres indépendants appliqués. La soumission native reste disponible si les scripts tardent ou échouent. Le formulaire hydraté doit toujours permettre de modifier marque et modèle avant une seule soumission.

Plan : séparer le choix natif de marque de l’affinage par modèle. Utiliser les mêmes critères GET publics et garder la validation en amont du lecteur. Rejouer le défaut sur le build privé avec le lecteur synthétique, vérifier la sélection et la navigation au clavier, les URL et le rendu mobile/bureau. Les suites générales et la revue de livraison reviennent à la CI et au coordinateur.

[Relevé de validation](../../docs/validation/TASK-0170.md).
