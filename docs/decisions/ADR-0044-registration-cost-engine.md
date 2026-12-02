# ADR-0044 — Contrat du moteur de coût d’immatriculation

**Statut** — proposé, livré pour revue indépendante. [TASK-0210](../../roadmap/tasks/TASK-0210-registration-cost-engine.md) porte les critères de passage. [ADR-0019](ADR-0019-fiscal-rule-versioning-readiness.md) exige l’acceptation de ce dossier avant l’étape B.

## Consommateur et périmètre

Le consommateur V1 est la page web `/carte-grise`. Le moteur de `packages/fiscal-rules` fournira localement une estimation détaillée à un particulier qui achète une voiture M1 de genre VP d’occasion, déjà immatriculée comme véhicule de tourisme en France, avec délivrance d’un certificat définitif expédié en France métropolitaine (13 régions). Le périmètre couvre une mutation ordinaire. Neuf, import, DROM, sociétés, utilitaires, collection, démarches assimilées sans vente, régimes particuliers et transformations avec incidence fiscale rejoignent le guide prévu par [ADR-0024](ADR-0024-official-registration-guide.md). Par exemple, un remplacement après intempéries peut modifier Y1 et Y4. Si les faits ne permettent pas de qualifier le corridor, le moteur s’abstient.

Le dossier de [sources et interprétations](../fiscal/registration-fr-sources.md) et les [cas calculés à la main](../fiscal/registration-fr-reference-cases.md) font partie du contrat. Le périmètre établi et les points non établis restent vérifiables par poste.

## Applicabilité dans le temps

Le CIBS L. 421-33, 2°, rattache Y1 à la **délivrance du certificat d’immatriculation résultant du changement de propriétaire**. Son 1° retient la délivrance pour Y4. France Titres indique que, dans son parcours, le paiement des taxes correspond à la délivrance fiscale. Le moteur demande la date réelle ou estimée de délivrance du certificat définitif. Une date supposée est affichée comme hypothèse d’estimation. La date de vente, de dépôt, d’édition physique, de réception ou la date courante du système ne se substituent pas silencieusement à la date légale. La première immatriculation sert au calcul de l’âge selon L. 421-45. [Dossier, règles ÉVÉNEMENT et ÂGE](../fiscal/registration-fr-sources.md#règles-communes-et-régionales).

Y5 est dû au titre de l’expédition. Dans le parcours ordinaire, il est chiffrable au même montant que celui qui accompagne la délivrance si le tarif est établi pour toute la période pertinente. En cas de changement entre délivrance et expédition qu’une règle officielle validée ne permet pas de résoudre, Y5 reste non calculé. [Dossier, règle ACHEMINEMENT](../fiscal/registration-fr-sources.md#règles-communes-et-régionales).

Les dates sont civiles dans la zone `Europe/Paris`, au format `YYYY-MM-DD`. La date officielle exprimée comme date civile est utilisée telle quelle. Un instant ne rentre dans ce contrat qu’après conversion explicite à partir d’un instant horodaté avec fuseau ou décalage connu. Toute conversion est traçable et ne doit pas tronquer implicitement une date UTC. Les bornes `effective_from` et `effective_to` sont toutes deux inclusives. Deux versions adjacentes se rejoignent quand la suivante commence le lendemain civil de la dernière journée de la précédente. Une fin inconnue peut rester ouverte juridiquement, mais le jeu de règles fixe une fenêtre de couverture validée pour le calcul. Une date future au-delà de cette fenêtre, même avec tarif sans date de fin, est non calculée. Les cas du 31 décembre/1er janvier, du 28 février/1er mars et du 31 mars/1er avril fixent ces transitions. Pour l’âge, comparer les dates civiles au dixième anniversaire. Le cas du 29 février reste non calculé autour de l’anniversaire tant que la convention n’est pas validée.

## Données, identité et sélection

Une série identifie durablement le corridor, le poste, le territoire compétent et le rôle de la règle dans ce poste. Les rôles utiles sont le tarif de base Y1, la modulation énergie, l’âge, la majoration francilienne, l’arrondi, la taxe fixe Y4 et la redevance Y5. Les règles nationales sont explicitement nationales. Le tarif Y1 et le statut énergétique sont résolus pour la région exacte. En particulier, l’absence documentée d’un tarif particulier L. 421-49 est une règle positive et sourcée pour la période où elle est établie.

Chaque version immuable porte un identifiant unique dans sa série, le territoire, la valeur et l’unité, les bornes, le champ d’application et les références probantes (URL officielle, article ou acte précis, extrait exact, publication, effet et consultation). Un identifiant de publication du jeu fige l’ensemble des versions, les fenêtres de couverture, la version du contrat et l’ordre de composition. Une modification de valeur, d’effet ou d’interprétation publie une nouvelle version. Une correction purement éditoriale de la preuve a sa propre révision, reliée à la précédente. Les anciennes publications et leurs contrats restent identifiables pour le rejeu.

Pour chaque rôle nécessaire, sélectionner dans le jeu choisi la version couvrant le territoire, la date et les faits. Chaque rôle doit avoir exactement un candidat sur le cas. Un trou, un chevauchement, une source retirée sans remplacement confirmé, une version hors fenêtre ou une combinaison dont l’applicabilité est indéterminée donne « non calculé » avec une raison explicite. L’ordre ne dépend ni de la publication la plus récente, ni de l’ordre des données, ni d’un autre territoire. Les séries se composent uniquement selon les règles sourcées ci-dessous. Une modification incompatible des unités, entrées, bornes ou sens des sorties change la version majeure du contrat. Les consommateurs fixent une version compatible et les liens partagés indiquent le jeu utilisé.

## Entrées et calcul

| Fait | Origine et traitement |
| --- | --- |
| Démarche, acheteur particulier, VP/M1, précédente immatriculation française comme véhicule de tourisme, absence de situation particulière | Confirmation explicite de l’acheteur et données du certificat lorsque disponibles. Une transformation, un usage particulier ou un historique ambigu empêche de conclure à l’inapplicabilité des malus. |
| Région du domicile habituel du nouveau détenteur | Déclaration de l’acheteur, normalisée avec un identifiant territorial stable. Aucune adresse précise requise. |
| Puissance fiscale | P.6 du certificat, entier en CV. Une valeur fournie ou reconnue sans preuve reste déclarative. Une valeur manquante, incohérente ou dont la validité ne peut pas être établie donne Y1 non calculé. |
| Énergie | P.3 du certificat ou déclaration explicite correspondant à sa nomenclature. EL, H2, HE et HH sont les codes L. 421-49 selon le BOFiP. Essence/électricité et autres mélanges avec carburant ne relèvent pas de cet article. |
| Première immatriculation | Rubrique B du certificat, jour civil complet. Une date après la délivrance est invalide. |
| Délivrance du certificat définitif | Jour civil déclaré avec statut réel ou prévu. Pour un historique, privilégier la date de délivrance établie par le titre ou la démarche officielle. |

Chaque fait porte une provenance et un niveau de confiance, par exemple déclaré, appuyé par certificat ou contradictoire. Une contradiction matérielle exige une résolution explicite du fait concerné. Ni le lieu du vendeur, ni une estimation de CV depuis les kW, ni le texte d’une annonce ou d’un LLM ne comblent un fait fiscal manquant. Les émissions, la masse et l’origine douanière ne sont pas requises pour la mutation ordinaire. Un cas qui requiert ces faits sort du corridor de ce moteur. [Vehicle Intelligence](../VEHICLE_INTELLIGENCE.md).

1. Déterminer le tarif de base de la région et ajouter la majoration unitaire francilienne si applicable. La majoration suit les modulations de Y1.
2. Appliquer le tarif particulier énergie s’il existe et s’applique, sinon le tarif ordinaire avec le demi-tarif si l’âge atteint dix ans. L. 421-45 réserve la réduction d’âge aux véhicules sans tarif particulier applicable. Aucun double demi-tarif.
3. Multiplier par P.6. Garder les montants d’entrée et de sortie en centimes entiers et la fraction intermédiaire exacte (numérateur entier et dénominateur 2 si nécessaire). Arrondir Y1 à l’euro le plus proche, 0,50 € vers le haut, uniquement sur le résultat de la liquidation. Aucun arrondi intermédiaire du tarif ni de la majoration.
4. Ajouter Y4 et Y5 aux valeurs établies pour la période. Y5 conserve ses centimes.

## Résultats et explication

- **Calculé** par poste, y compris un zéro justifié, avec montant en centimes, formule, références de source/version, fenêtre d’effet et hypothèses utilisées. Le résultat d’ensemble inclut un total uniquement si tous les postes applicables sont calculés.
- **Non calculé** par poste si les entrées, la couverture ou les preuves ne suffisent pas. Indiquer la donnée manquante ou le conflit, afficher les postes calculables et omettre le total. La vue différencie l’abstention d’une exonération.
- **Hors périmètre** pour une opération connue comme exclue. Y2, malus CO₂ et masse et taxes annuelles sur les véhicules de société sont indiqués comme non applicables avec leur raison uniquement lorsque la mutation ordinaire est établie. Une transformation possiblement taxable n’est pas un zéro.

La page explique la date supposée et les sources en français, avec détail par poste et accès au simulateur officiel. Étape B couvre les états vide, partiel, calculé, non calculé, hors périmètre et hors ligne. Navigation clavier, annonces adaptées au lecteur d’écran, contraste AA, zoom texte 200 %, revue à 390 et 1280 px en clair et sombre. Le calcul local vise moins de 5 ms, sans requête réseau. Le partage reste facultatif et ne transporte ni identité, ni adresse, ni VIN, ni immatriculation, ni pièce justificative. [Contrat UX](../PRODUCT_UX.md).

## Exploitation, audit et revue

| Responsabilité ADR-0019 | Preuve et responsable |
| --- | --- |
| Consommateur, périmètre, explication et incertitude | Pilotage produit valide le corridor et les états de la page ci-dessus. L’équipe UX valide le parcours et les preuves accessibles de l’étape B. |
| Sources, interprétation et applicabilité temporelle | Référent fiscal valide les textes et les questions ouvertes. Astra relit en contexte indépendant le contrat et revérifie un échantillon de sources ligne par ligne avant l’autorisation d’exécuter l’étape B. |
| Actualité et corrections | Responsable données vérifie DILA et les actes régionaux, Légifrance et BOFiP avant publication, autour des échéances annoncées et au moins chaque trimestre. Il consigne la relecture datée et prépare les correctifs sourcés. Une vérification confirmant le même barème prolonge sa couverture selon la preuve, sans modifier l’historique. |
| Identité, sélection, compatibilité | Responsable architecture valide série/version/publication, règles d’abstention et rejeu. Toute correction remplace la publication active par une nouvelle publication testée qui indique les preuves remplacées et pourquoi. |
| Entrées et provenance | Responsable Vehicle Intelligence valide les correspondances B, P.3 et P.6, les preuves par champ et les abstentions. |
| Audit et rétention | Responsables données et confidentialité valident la rétention des références publiques et des versions immuables dans Git, conformément aux droits d’accès et de citation. Chaîne d’audit par poste : preuves des faits → règle et sources → identifiant de publication et contrat → formule et montant. Rejeu avec les faits fournis volontairement et la publication d’origine. Le moteur local ne conserve ni titre ni dossier individuel côté serveur. Les anciens résultats ne sont pas réécrits lors d’une correction. |
| Vérification et exploitation | Développement et référent fiscal traduisent les cas de référence en tests et vérifient frontières, géographie, provenance, arrondi, conflit, péremption, rejeu, absence de total partiel et rollback. Plateforme vérifie les diagnostics anonymes de chargement des règles par publication, poste et raison, sans journaliser les faits fournis par l’acheteur. |

Si une source n’a pas été reconsultée depuis plus de 12 mois, l’interface signale sa péremption. Un résultat courant ou futur dépendant de cette preuve périmée est non calculé jusqu’à nouvelle validation. Le rejeu d’une situation historique reste rattaché à la publication et à l’état de preuve de l’époque, avec indication d’une correction connue. Une anomalie isolée arrête le poste concerné. Un jeu structurellement invalide ne doit pas être publié. Aucun rafraîchissement automatique depuis le navigateur.

Pour l’étape B, tester en CI le retour à la publication précédente uniquement si ses fenêtres et ses preuves couvrent encore le cas. Sinon retirer le calcul concerné et conserver le guide officiel. La V1 locale n’exige pas de migration de données individuelles. Les liens conservant un identifiant de publication doivent rester interprétables ou afficher que la version est indisponible. Le rollback de l’étape A est le revert de sa PR documentaire. Les questions ouvertes dans les sources, dont les cas de transition, restent des abstentions explicites pour les versions et entrées concernées.
