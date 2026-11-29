# TASK-0169 — Retrouver un favori après lecture de sa fiche

**État** — Implémentation web pour revue du coordinateur. Base `origin/main@b476e783`.

**Parcours** — Depuis « Enregistrés », ouvrir la fiche d’un favori, puis revenir à la carte par « Retour à mes listes ». La liste peut contenir plusieurs favoris, avoir changé pendant la lecture ou être consultée hors connexion.

**Critères d’acceptation**

- Le retour reste accessible pendant le chargement et après un échec de lecture. Il ramène au même favori avec ou sans résultats précédents.
- Le clavier retrouve le bouton d’ouverture lorsque la carte est lisible. Pendant la relecture, la carte reste une cible stable. Après retrait, le focus rejoint le titre des favoris ou, si la section est absente, celui de Mes listes.
- Les flèches du navigateur retrouvent l’origine de leur propre entrée. Le partage et la visite directe gardent leur comportement autonome. La navigation entre résultats conserve le tri et son retour existant.
- L’origine du favori reste limitée au document. Aucune modification du fragment public ni du format des favoris.

**Dépendances et contrats** — [Parcours synthétique et favoris](TASK-0103-synthetic-web-flow.md), [liens de publication](TASK-0112-synthetic-publication-links.md), [navigation dans les résultats chargés](TASK-0126-loaded-listing-navigation.md), [UX](../../docs/PRODUCT_UX.md), [définition de fini](../../docs/DEFINITION_OF_DONE.md). Les trois parcours sont intégrés sur la base.

**Responsabilités** — Réalisation et validation ciblée par le sous-agent web. Revue, CI générale et intégration par le coordinateur. [Scénarios et preuves](../../docs/validation/TASK-0169.md).
