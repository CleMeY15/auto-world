# TASK-0179 — Vérifier une publication depuis la comparaison

P1 · Compare / Verify · Prototype synthétique · Branche `t3/compare-column-detail-links`, base `2477b776`. Exécution frontend Codex gpt-6.2-astra, effort ultra. Revue indépendante effectuée, correction d’accessibilité validée localement, intégration en attente.

Depuis la comparaison courante, enregistrée ou reçue, ouvrir au clavier ou au toucher la fiche correspondant à une colonne chargée. Annoncer le nouvel onglet, conserver les noms de colonnes, les métadonnées, la sélection, le filtre et le focus au retour.

1. Réutiliser la table partagée, le constructeur de lien de publication et la fiche directe sur `/demo`. La comparaison reçue ou enregistrée dépend de la lecture complète déjà exigée par `ComparisonLinkReview`.
2. Vérifier les destinations des colonnes, le prix historique du corpus et le retour au lien par un parcours clavier rendu. Vérifier les vues mobile et bureau ainsi que la barrière de chargement existante.
3. Consigner résultats et limites dans la [preuve](../../docs/validation/TASK-0179.md). La ligne de prix de PR #313 et les tableaux globaux relèvent du coordinateur.

Lot local au composant. Les données et leur disponibilité restent régies par la fiche existante et le [contrat du prototype](../../docs/PROTOTYPE_WEB.md).
