# SalvageAlert — inspiration pour la fiche de décision

## Périmètre réellement observé

Le propriétaire cite SalvageAlert comme référence de présentation, de fluidité et de fonctionnalités. Consultation le 30 novembre 2026 dans le navigateur T3. L'accueil de [salvagealert.com](https://salvagealert.com/) a renvoyé HTTP 403, « Sorry, you have been blocked ». Aucune navigation du site, fluidité, adaptation mobile ou performance réelle n'a donc été validée. Aucun compte créé ni extension installée.

La [fiche officielle de l'extension](https://chromewebstore.google.com/detail/salvagealert-auction-lot/ojjlhkbmchhdebkjakofiecglngackeo?hl=fr), publiée par Fleetiqo LLC et renvoyant vers ce domaine, est accessible. L'éditeur décrit un panneau sur les pages de lots de plusieurs sites d'enchères, avec coût détaillé, historique de ventes/remises en vente, comparables et suivi du VIN lorsqu'il est disponible. Il distingue son service des plateformes d'enchères. Ce sont des fonctions annoncées, pas des intégrations ou calculs testés ici.

Deux captures publiées sur cette fiche ont été examinées :

- [Capture du panneau dans une page de lot](https://lh3.googleusercontent.com/sUk2HMaJfLXVdRTsggtpluu8cz1vskWBrXMhom1GOH4aRUJQSr_mzyyk3EoIzKGdOotBp32CqNwOZYb4G-0fG82-=s1280-w1280-h800) : contexte du véhicule conservé, en-tête sombre, contenu clair, sections par onglets, frais en lignes et total distinct. Le fond est une page Copart ; son interface ne doit pas être attribuée à SalvageAlert.
- [Capture des vues coût et extension](https://lh3.googleusercontent.com/NeQ2ITyAoG_6xnhXAkHL4EFJIVoilraO3JHQmge9f4K08RHMDqwf-LZ17fm9Vw4sqdtldMGXjDn4m4EFqu5EAeDBpQ=s1280-w1280-h800) : saisie du montant près de sa décomposition, actions d'enregistrement et de suivi proches du résultat, raccourcis vers les éléments suivis. Une capture de panneau étroit n'est pas une preuve de responsive mobile ou d'actions réellement persistantes.

Le point inspirant est une **information de décision rassemblée près du véhicule**. C'est notre interprétation de ces supports ; le ressenti de fluidité rapporté par le propriétaire reste à examiner sur le site accessible. Aucun logo, actif, code ou montant de ces captures n'est repris dans le produit.

## Propositions pour AutoFindex

Les choix ci-dessous complètent [DESIGN](../../DESIGN.md) et les jalons de l'[EPIC-001](../../roadmap/epics/EPIC-001-buyer-decision.md). Ils sont proposés, non implémentés. La recette J0 et les frontières de données restent inchangées.

| Priorité / jalon | Proposition | Réutilisation et critère de validation |
| --- | --- | --- |
| Première tranche visuelle, J1/J2 | **Fiche de décision** : identité/photo, prix vendeur et pays connu, résumé du coût, faits utiles et prochaine action. Navigation interne « Aperçu », « Coûts », « Historique », avec comparaison accessible depuis la sélection. | Réutiliser galerie, composants, date de provenance et lien source. Tester lecture à 390 px, à 200 % et au clavier ; chaque valeur absente reste explicite. Sections ou ancres sur téléphone ; un panneau récapitulatif sur bureau est une option à tester, pas une couche d'interface imposée. |
| Même tranche, J1/J2 | **Comparer sans perdre les résultats** : sélectionner deux ou trois candidats depuis la liste, ouvrir les différences, revenir au même endroit. | Le prototype possède déjà une sélection directe ; le membre passe actuellement par Favoris. Adapter les protections de session/retraits avant transposition. Vérifier filtres, tri, position, focus et sélection au retour ; aucun état d'une autre session ne doit être restauré. |
| J2, calculs qualifiés en J4 | **Mon budget réel** : prix d'achat, devise d'origine, conversion datée, transport, frais et formalités, avec hypothèses modifiables quand elles sont prises en charge. | Réutiliser le dossier import. Le prototype [0175](../../roadmap/tasks/TASK-0175-mise-plafond.md) illustre déjà une mise plafond sur barème fictif ; ne pas le reconstruire ni le présenter comme calcul réel. Poste obligatoire manquant : sous-total connu, total/plafond obsolète retiré. Chaque calcul réel dépend du corridor et des règles qualifiées. |
| J3 | **Enregistrer et suivre comme deux choix distincts** : conserver sa sélection, puis choisir baisse de prix, nouvelle correspondance ou changement disponible. | Favori de session et seuil synthétique existent. Persistance et canal de notification restent à développer selon les contrats J3. Tester absence d'abonnement implicite, pause, désabonnement, retrait et rejeu d'événement. |
| Après qualification de l'identité et des observations | **Suivre le véhicule à travers ses annonces** : montrer réapparitions et offres alternatives quand le rapprochement est prouvé. | Distinguer annonce, véhicule résolu et VIN disponible légalement. Cas ambigu : aucune fusion silencieuse. Une nouvelle publication n'est pas nécessairement un véhicule nouvellement arrivé sur le marché ; une disparition ne prouve pas une vente. |

La proposition conserve notre identité AutoFindex, les tokens et les cinq destinations cibles. L'enchère reste un contexte spécialisé : ne pas transformer chaque prix automobile en mise ou chaque acheteur en acquéreur de véhicule accidenté. Une extension de navigateur serait un produit distinct nécessitant droits, permissions et usage démontré ; elle n'est pas ajoutée au MVP par cette inspiration.

## Ce que « fluide » devra signifier chez nous

- Accès direct aux éléments de décision, avec peu d'allers-retours entre fiche, comparaison et dossier ; chaque action principale est identifiable sans ouvrir tous les onglets.
- Géométrie stable pendant le chargement des photos et des faits ; états lent, hors ligne, erreur, inconnu et retiré prévus. La stabilité ne se démontre pas sur une capture statique.
- Réutilisation des tokens de mouvement existants (120/180 ms) et du mouvement réduit, sans retarder la recherche ni le focus pour terminer une animation. Ces durées sont celles du dépôt, pas une mesure de SalvageAlert.
- Protocole avant livraison : navigation aller-retour sur 390 × 844 et 1440 × 900, contrôle à 320 px, texte agrandi, clavier/lecteur d'écran, latence simulée et restauration du contexte. Mesurer le budget de recherche existant et la stabilité visuelle ; ne pas déduire une performance de la présence d'un skeleton.

## Suite et limites

Pour cette référence, la première piste à cadrer est la fiche de décision avec comparaison accessible depuis les résultats, sur fixtures, en réutilisant les composants et sans nouvelle formule fiscale. Sa sélection reste soumise au diagnostic [0204](../../roadmap/tasks/TASK-0204-useful-inventory-baseline.md) et aux dépendances J1/J2 ; elle ne remplace pas la séquence active. La partie « coût complet » et la surveillance durable conservent leurs dépendances distinctes. Les parcours 0200/0199 ne sont pas élargis par cette proposition.

Pour une étude fidèle de l'accueil, des transitions et du mobile de SalvageAlert, il reste à disposer d'une session de navigation accessible ou d'une courte vidéo/captures fournies par le propriétaire. Aucun contournement du blocage n'a été tenté. Les onglets ouverts pour cette consultation ont été fermés.

## Relecture et portée documentaire

Analyse locale et revue indépendante Codex gpt-6.2-sol/high en lecture seule sur le diff issu de `036603b1` : APPROVE pour ce périmètre documentaire. Les deux précisions éditoriales demandées (destinations cibles et priorité de cette piste) sont intégrées. Les preuves de navigation et captures de référence sont celles décrites ci-dessus ; aucune UI AutoFindex n'a été modifiée ni testée dans ce travail. Liens et secrets sont contrôlés localement ; CI source/main et nouvelle revue visuelle restent hors de cette proposition. Retour arrière : revert documentaire ciblé, sans effet sur services ou données.
