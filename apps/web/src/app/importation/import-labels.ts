import { regions, type ImportPostKey } from "@auto-world/fiscal-rules";
import { energies } from "../carte-grise/registration-input.ts";

const yesNo = { yes: "Oui", no: "Non" };
const certificate = "Certificat allemand ou certificat de conformité européen (COC).";
const sale = "Acte de cession ou facture du vendeur.";
const frenchTitle = "Titre français ou calendrier prévu pour sa délivrance.";
const qty = "integer";
const date = "date";

export const fields = {
  corridor: ["Votre achat", "Vous achetez comme particulier domicilié en métropole et retirez vous-même la voiture en Allemagne. Vérifiez la catégorie M1 en J et les titres antérieurs : première immatriculation permanente en France, hors déménagement ou transformation.", {
    "de-fr-private-m1": "Mon achat correspond", excluded: "Autre situation (y compris réimportation)",
  }],
  seller: ["Vendeur en Allemagne", sale, { private: "Particulier", "professional-normal": "Professionnel au régime normal", "professional-margin": "Professionnel avec TVA sur marge" }],
  firstRegistration: ["Première immatriculation", "Rubrique B du titre, y compris si la première immatriculation précède le titre allemand.", date],
  delivery: ["Livraison du véhicule", "Bon de livraison ou procès-verbal de remise.", date],
  deliveryKm: ["Kilométrage à la livraison (km)", "Relevé du compteur à la remise du véhicule.", qty],
  energy: ["Énergie", "COC ou rubrique P.3 de la carte grise.", { ...energies, "fuel-hybrid": "Hybride avec carburant, GPL ou GNV", E85: "Superéthanol E85" }],
  co2Gkm: ["Émissions de CO₂ (g/km)", "Valeur homologuée du COC ou rubrique V.7.", qty],
  cycle: ["Cycle de mesure du CO₂", "Protocole indiqué près des émissions sur le COC.", { wltp: "WLTP", nedc: "NEDC" }],
  massKg: ["Masse en service (kg)", "Rubrique G du certificat, distincte du poids maximal autorisé.", "positiveDecimal"],
  powerCv: ["Puissance administrative (CV)", "Rubrique P.6 française ou équivalence attestée. La puissance en kW ne suffit pas.", "positive"],
  homeRegion: ["Région du domicile", "Justificatif du domicile français.", regions],
  department: ["Département du domicile", "Numéro du département métropolitain, par exemple 06 ou 2A.", "department"],
  firstService: ["Première mise en service", "Facture initiale ou pièce attestant la mise en circulation pour la TVA.", date],
  transfer: ["Date de cession", sale, date],
  pricePaidEuroCents: ["Prix payé au vendeur (€)", "Montant effectivement réglé en euros, centimes compris.", "money"],
  netEuroCents: ["Prix hors taxe (€)", "Base simple en euros sur la facture, hors TVA étrangère.", "money"],
  foreignVatToCorrect: ["TVA étrangère à rectifier", "Vérifiez les mentions de taxe sur la facture.", yesNo],
  euCirculation: ["Circulation ordinaire dans l’Union européenne", "Vérifiez le statut douanier sur les pièces de vente et de circulation.", yesNo],
  vatVehicle: ["Véhicule motorisé au sens de la TVA", "COC : cylindrée supérieure à 48 cm³ ou puissance supérieure à 7,2 kW.", yesNo],
  title: ["Titre français demandé", frenchTitle, { permanent: "Définitif directement", "ordinary-cpi-identical-final": "Certificat provisoire ordinaire taxable puis définitif identique" }],
  titleTiming: ["Date prévue ou constatée", frenchTitle, { planned: "Prévue", actual: "Constatée" }],
  titleDate: ["Délivrance du titre taxable", frenchTitle, date],
  shipment: ["Envoi du titre définitif", "Avis d’expédition de France Titres.", date],
  cpiRegion: ["Région de la demande provisoire", "Lieu du dépôt de la demande de certificat provisoire.", regions],
  ww: ["Immatriculation provisoire WW", "Certificat WW distinct du titre définitif.", { absent: "Aucun WW", "issued-taxable": "WW taxable délivré" }],
  wwDate: ["Délivrance du WW", "Date sur le certificat provisoire WW.", date],
  quitusRequest: ["Demande de quitus fiscal", "Accusé de dépôt de la demande aux impôts.", date],
  application: ["Dépôt du dossier français", "Accusé de dépôt France Titres.", date],
  vinMatches: ["Numéro de série identique sur les pièces", "Comparez la rubrique E et le COC sans saisir le numéro.", yesNo],
  reception: ["Homologation du véhicule", "Rubriques D.2 et K, catégorie J et COC.", { "eu-complete": "Européenne, véhicule complet", "eu-completed": "Européenne, véhicule complété", "non-eu": "Hors réception européenne" }],
  conformity: ["Justificatif de conformité", "COC fourni, attestation de vérification des données techniques (AVDT) ou réception à titre isolé (RTI) par la DREAL.", { provided: "Pièce de conformité fournie", avdt: "Attestation AVDT", "rti-general": "Réception individuelle générale", "rti-I": "Réception individuelle, annexe I", "rti-II": "Réception individuelle, annexe II" }],
  presentation: ["Présentation à la réception", "Convocation ou attestation du service de réception.", date],
  exportPlate: ["Plaque export allemande demandée", "Décision du service allemand d’immatriculation.", yesNo],
  exportDecisionDate: ["Attribution de la plaque export", "Date de la décision allemande.", date],
  ctReport: ["Dernier contrôle technique", "Date sur le procès-verbal allemand.", date],
  ctRetestRequired: ["Contre-visite prescrite", "Conclusion du procès-verbal de contrôle.", yesNo],
  qualifiedTitleKm: ["Kilométrage cumulé à la délivrance (km)", "Relevé attesté à la date exacte du titre français, utile dès 2027.", qty],
  replacementOdometerUnresolved: ["Compteur remplacé sans kilométrage reconstitué", "Historique des compteurs et justificatif à la délivrance.", yesNo],
  externallyRechargeable: ["Hybride rechargeable sur secteur", certificate, yesNo],
  electricKw: ["Puissance électrique de propulsion (kW)", certificate, "decimal"],
  urbanRangeKm: ["Autonomie électrique urbaine (km)", certificate, "decimal"],
  accessible: ["Véhicule accessible en fauteuil roulant", "Mention d’accessibilité sur le certificat.", yesNo],
  disabilityExempt: ["Droit personnel à une exonération du malus", "Vérifiez le justificatif du bénéficiaire et son droit pour ce véhicule.", yesNo],
  seats: ["Nombre de places", "Rubrique S.1 du certificat.", "positive"],
  dependentChildren: ["Enfants à charge", "Justificatifs du foyer à la date du titre.", qty],
  familyIntervalEligible: ["Délai entre deux remboursements respecté", "Vérifiez la date du précédent remboursement familial et les justificatifs du foyer.", yesNo],
} as const;

export type Field = keyof typeof fields;
export const groups = [
  ["L’achat", ["corridor","seller","firstRegistration","delivery","deliveryKm"]],
  ["Caractéristiques du véhicule et domicile", ["energy","co2Gkm","cycle","massKg","powerCv","homeRegion","department"]],
  ["Vente et TVA", ["firstService","transfer","pricePaidEuroCents","netEuroCents","foreignVatToCorrect","euCirculation","vatVehicle"]],
  ["Titres français et quitus", ["title","titleTiming","titleDate","shipment","cpiRegion","ww","wwDate","quitusRequest","application"]],
  ["Homologation et contrôle technique", ["vinMatches","reception","conformity","presentation","exportPlate","exportDecisionDate","ctReport","ctRetestRequired","qualifiedTitleKm","replacementOdometerUnresolved","externallyRechargeable","electricKw","urbanRangeKm"]],
  ["Exonérations et famille", ["accessible","disabilityExempt","seats","dependentChildren","familyIntervalEligible"]],
] as const satisfies readonly (readonly [string, readonly Field[]])[];

export const postNames = {
  vat: "TVA française", customs: "Droits de douane", quitus: "Quitus fiscal", conformity: "Conformité",
  ct: "Contrôle technique", exportDecision: "Attribution des plaques export", plates: "Fabrication des plaques",
  transport: "Transport", ancillary: "Frais annexes", Y1: "Taxe régionale (Y1)", Y2: "Taxe de transport (Y2)",
  Y4: "Taxe fixe (Y4)", Y5: "Envoi du titre (Y5)", wwY1: "Taxe régionale du WW", wwY4: "Taxe fixe du WW",
  wwY5: "Envoi du WW", co2: "Malus CO₂", mass: "Malus sur la masse",
} satisfies Record<ImportPostKey, string>;

export const reasons: Record<string, string> = {
  "scope-unknown": "Confirmez votre situation.",
  "scope-excluded": "Utilisez le simulateur officiel pour cette démarche.",
  "event-unknown": "Indiquez le titre taxable, le type de date et la date de délivrance correspondante.",
  "region-unknown": "Indiquez la région compétente pour le titre taxable.",
  "power-unknown": "Indiquez la puissance fiscale P.6 en CV, avec un entier positif.",
  "energy-unknown": "Indiquez l’énergie figurant en P.3.",
  "first-registration-invalid": "Indiquez la date B de première immatriculation, au plus tard à la délivrance du titre.",
  "fact-conflict": "Deux informations se contredisent. Vérifiez les renseignements saisis.",
  "leap-anniversary": "Le tarif dépend de la convention retenue pour le dixième anniversaire d’un 29 février.",
  "coverage-gap": "Le barème applicable à cette date n’est pas établi dans les sources vérifiées.",
  "rule-conflict": "Deux règles couvrent la même date. Le montant reste à confirmer.",
  "shipment-transition": "Le tarif peut changer entre la délivrance et l’envoi. Vérifiez la redevance sur le simulateur officiel.",
  "shipment-before-issue": "La date d’envoi précède la date de délivrance.",
  "shipment-date-unknown": "Indiquez la date d’envoi ou la date de délivrance du titre taxable.",
  "stale-source": "La source doit être vérifiée de nouveau avant de chiffrer ce poste.",
};
export const copy = {
  simulator: "Vérifier sur le simulateur officiel",
  refundNote: "Le remboursement se demande après paiement et ne réduit pas la somme à avancer.",
  family: "Remboursement familial éventuel",
  afterTitle: "Après l’immatriculation",
  outsidePosts: "Postes hors périmètre",
  excluded: "Postes hors du sous-total",
  included: "Postes inclus dans le sous-total",
  partial: "Estimation partielle. Seuls les montants calculés entrent dans le sous-total.",
  notProvided: "Non renseigné",
  noneCalculated: "Aucun poste calculé",
  subtotal: "Sous-total des postes connus",
  outsidePurchase: "Opération hors périmètre de l’achat Allemagne–France.",
  unknown: "Non calculé",
  askEstimate: "Non calculé · Estimation à demander",
  outOfScope: "Hors périmètre",
  estimate: "Votre estimation",
  shareLink: "Lien à copier",
  shareButton: "Partager par lien",
  quoteScope: "Devis limité à ce poste.",
  invalidQuote: "Renseignez la date et le montant en euros, centimes compris.",
  quoteDate: "Date sur le devis",
  quoteAmount: "Montant du devis (€)",
  noExpense: "Absence de frais confirmée sur pièce",
  datedQuote: "Devis daté en euros",
  getQuote: "Devis à obtenir",
  expenses: "Devis et frais annexes",
  shared: "Caractéristiques partagées chargées. Complétez votre situation avant le calcul.",
  outside: "Opération hors périmètre.",
  invalid: "Vérifiez le champ signalé.",
  calculate: "Calculer les frais",
  choose: "Choisir…",
  officialSteps: "Accéder aux démarches officielles",
  heading: "Estimer le coût",
  intro: "Avec la facture et le certificat allemand, estimez les taxes et les frais à avancer en France. Laissez vide ce que vous ignorez.",
  empty: "Renseignez les informations dont vous disposez pour obtenir le détail des frais.",
  offline: "Hors ligne · Le calcul reste disponible sur cet appareil. Les sources officielles nécessitent une connexion.",
  sharing: "Le lien reprend uniquement les caractéristiques du véhicule et de la vente. Le destinataire devra compléter le domicile, les montants et les droits personnels.",
  invalidLink: "Les valeurs ou la version du barème de ce lien sont incompatibles. Commencez une nouvelle estimation.",
  disclaimer: "Cette estimation informative ne constitue pas un avis fiscal.",
};

const formulaTerms: Record<string, string> = {
  private: "vente entre particuliers", "professional-normal": "professionnel au régime normal",
  "professional-margin": "professionnel sur marge", "rti-general": "réception individuelle générale",
  "rti-I": "annexe I", "rti-II": "annexe II", wltp: "WLTP", cv: "CV",
  accessible: "accessibilité du véhicule", disability: "droit personnel",
  electric: "motorisation électrique ou hydrogène", massEnergy: "motorisation exonérée",
  massEnergyOld: "motorisation exonérée",
};
export function formulaLabel(formula: string) {
  return formula.replace(/\b[A-Za-z]+(?:-[A-Za-z]+)?\b/gu, term => formulaTerms[term] ?? term);
}
