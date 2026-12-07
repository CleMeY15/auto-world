import { regions, type ImportFacts, type ImportPostKey } from "@auto-world/fiscal-rules";
import { energies, formatCivilDate } from "../carte-grise/registration-input.ts";

const yesNo = { yes: "Oui", no: "Non" };
const certificate = "Certificat allemand ou certificat de conformité européen (COC).";
const sale = "Acte de cession ou facture du vendeur.";
const frenchTitle = "Titre français ou calendrier prévu pour sa délivrance.";
const qty = "integer";
const date = "date";

export const fields = {
  corridor: ["Votre achat", "Vous achetez comme particulier domicilié en métropole et retirez vous-même la voiture en Allemagne. La rubrique J du certificat doit indiquer M1 (voiture destinée au transport de personnes). Il s’agit de sa première immatriculation permanente en France, hors déménagement ou transformation.", {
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
  pricePaidEuroCents: ["Prix payé au vendeur (€)", "Montant en euros figurant sur la preuve de paiement.", "money"],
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
  transport: "Transport", ancillary: "Frais annexes", Y1: "Taxe régionale", Y2: "Taxe de transport",
  Y4: "Taxe fixe", Y5: "Envoi du titre", wwY1: "Taxe régionale du WW", wwY4: "Taxe fixe du WW",
  wwY5: "Envoi du WW", co2: "Malus CO₂", mass: "Malus sur la masse",
} satisfies Record<ImportPostKey, string>;

export const reasons: Record<string, string> = {
  "Absence de débours confirmée sur pièce.": "Votre justificatif confirme que vous n’avez rien à payer pour ce poste.",
  "Ancienne rédaction hybride de ce millésime à vérifier.": "Faites confirmer le barème applicable à cette motorisation hybride pour l’année de première immatriculation.",
  "Anniversaire bissextile du véhicule à qualifier.": "La première mise en service date d’un 29 février. Faites confirmer l’âge retenu à la cession.",
  "Arrondi de la masse après abattement à qualifier.": "Faites confirmer la masse retenue après abattement et son arrondi.",
  "Arrondi de l’assiette E85 décisif à établir.": "Faites confirmer l’arrondi après l’abattement pour le superéthanol.",
  "Aucun WW.": "Vous n’avez pas demandé de certificat provisoire WW.",
  "Aucune plaque export demandée.": "Vous n’avez pas demandé de plaque export.",
  "Canal de dépôt à établir ou tarif du courriel inconnu.": "Vérifiez auprès des impôts comment déposer votre demande de quitus dans votre département à la date de la demande et si des frais s’appliquent.",
  "Canal et tarif historiques non établis.": "Vérifiez auprès des impôts la procédure et les frais à la date de la demande.",
  "Catégories hybrides concurrentes : vérifier la réception.": "Vérifiez la catégorie hybride sur le document d’homologation.",
  "Cellule NEDC historique absente du dossier.": "Faites confirmer le tarif correspondant aux émissions selon le cycle NEDC pour l’année de première immatriculation.",
  "Conditions familiales non remplies.": "Le nombre d’enfants, le nombre de places ou le délai déclaré ne permet pas de demander ce remboursement.",
  "Confirmer le corridor de l’opération.": "Indiquez si votre achat correspond à la situation décrite en début de formulaire.",
  "Convention de fin de mois décisive pour la tranche de décote.": "Faites confirmer la tranche de réduction applicable à la date anniversaire en fin de mois.",
  "Date inconnue.": "Vérifiez les dates de première immatriculation et de délivrance du titre français.",
  "Dates d’immatriculation et de délivrance à établir.": "Vérifiez la première immatriculation sur le certificat allemand et la date de délivrance prévue ou constatée du titre français.",
  "Dates incompatibles avec la réception WLTP présentée.": "Vérifiez le cycle de mesure des émissions et les dates figurant sur les certificats.",
  "Décision export ou version tarifaire à établir.": "Vérifiez la date d’attribution et le tarif auprès du service allemand qui délivre les plaques export.",
  "Faire rectifier la TVA étrangère avant liquidation.": "Demandez au vendeur de rectifier la TVA étrangère sur la facture.",
  "Liquider les deux taxes avant et après abattements familiaux.": "Vérifiez les montants des deux malus, avant et après la réduction pour enfants à charge.",
  "Mise en service postérieure à la livraison : vérifier les pièces.": "La mise en service indiquée suit la livraison. Vérifiez les deux dates sur vos pièces.",
  "Obtenir la facture simple hors taxe en euros et rectifier une TVA étrangère ou une mention de marge.": "Vérifiez le prix hors taxe en euros, le régime de marge et toute TVA étrangère à rectifier sur la facture.",
  "Obtenir la masse en service G.": "Relevez la masse en service à la rubrique G du certificat.",
  "Obtenir la qualification hybride et l’autonomie urbaine homologuée.": "Vérifiez le type d’hybride et l’autonomie électrique urbaine sur le certificat de conformité.",
  "Obtenir le P.6 français ou les émissions homologuées.": "Vérifiez la puissance fiscale française ou les émissions homologuées sur le certificat.",
  "Obtenir le kilométrage cumulé qualifié à la délivrance et un âge positif.": "Vérifiez le kilométrage total à la délivrance, y compris si le compteur a été remplacé, et la date de première immatriculation.",
  "Obtenir un devis daté en euros ou confirmer l’absence de frais.": "Demandez un devis daté en euros ou vérifiez si vos pièces confirment l’absence de frais.",
  "Obtenir voie de conformité, annexe et date de présentation.": "Vérifiez la procédure de conformité et, en cas de réception individuelle, l’annexe applicable et la date de présentation.",
  "Opération exclue du corridor Allemagne–France.": "Cette opération ne correspond pas à un premier titre français après un achat en Allemagne.",
  "Ordre des arrondis décisif au plafond commun.": "Faites confirmer le montant au plafond commun des deux malus. Il dépend de l’ordre des arrondis.",
  "Plafond masse à établir avec le barème CO₂ WLTP ou CV.": "Vérifiez le barème du malus CO₂ pour déterminer le plafond applicable au malus sur la masse.",
  "Première date du tarif AVDT inconnue.": "Vérifiez le tarif de l’attestation de vérification des données techniques à la date de présentation.",
  "Puissance électrique de propulsion à établir.": "Relevez la puissance électrique de propulsion sur le certificat de conformité.",
  "Qualifier la première modification et l’origine du zéro pour cette taxe.": "Vérifiez la première transformation du véhicule et le motif d’une éventuelle exonération antérieure.",
  "Qualifier la séquence de titres et la délivrance.": "Vérifiez le type de certificat français et sa date de délivrance.",
  "Qualifier la séquence des titres permanents.": "Indiquez le type de titre français demandé.",
  "Rapprocher le VIN des pièces techniques.": "Vérifiez que le numéro de série est identique sur le certificat et les pièces techniques.",
  "Réimportation après un titre français, hors corridor d’achat.": "Le véhicule a déjà eu un titre français avant sa réimportation.",
  "Source à revérifier après douze mois.": "Faites confirmer les règles en vigueur auprès de l’administration.",
  "Titre français ultérieur, hors corridor d’achat.": "Le véhicule a déjà eu un titre français définitif.",
  "Titre ultérieur hors corridor d’achat.": "Le véhicule a déjà eu un titre français définitif.",
  "Version de liquidation antérieure non couverte.": "Faites confirmer le barème en vigueur à la date du titre.",
  "Vérifier enfants, sièges et délai du foyer.": "Vérifiez le nombre d’enfants à charge, le nombre de places et la date du précédent remboursement.",
  "Vérifier la pièce de conformité au dépôt.": "Vérifiez la date de dépôt et la concordance du numéro de série entre le véhicule et le justificatif de conformité.",
  "Vérifier le compteur, la borne d’âge et le quantième des six mois.": "Vérifiez le kilométrage à la livraison et la date exacte des six mois de mise en service.",
  "Énergie homologuée nécessaire.": "Relevez la source d’énergie à la rubrique P.3 du certificat.",
  "Établir la circulation intracommunautaire ordinaire.": "Vérifiez la date de livraison et le statut douanier du véhicule.",
  "Établir la livraison, le régime du vendeur, le trajet UE, le transport et la qualification du véhicule.": "Vérifiez la date de livraison, le régime de TVA du vendeur, les conditions de transport dans l’Union européenne et les caractéristiques du véhicule.",
  "Établir la réception et le cycle homologué.": "Relevez l’homologation et le cycle de mesure des émissions sur le certificat de conformité.",
  "Établir le droit personnel ou l’accessibilité.": "Vérifiez votre justificatif d’exonération et la mention d’accessibilité du véhicule.",
  "Établir le titre français antérieur.": "Vérifiez si un titre français a déjà été délivré.",
  "Établir l’âge au moment de la cession.": "Vérifiez la date de première mise en service et la date de cession.",
  "scope-unknown": "Confirmez votre situation.",
  "scope-excluded": "Cette estimation couvre le premier titre français d’une voiture particulière achetée en Allemagne et retirée par l’acheteur. Une voiture déjà immatriculée en France, un déménagement ou une transformation relèvent d’une autre démarche.",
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
  "Y1/Y5 du WW non établis (D3), ou séquence inconnue.": "Vérifiez sur le certificat provisoire WW la taxe régionale et les frais d’envoi.",
  "VP M1 hors champ de Y2.": "La taxe de transport ne s’applique pas à cette voiture particulière.",
  "Montant non représentable en centimes.": "Vérifiez le montant sur votre justificatif.",
  "Montant avant arrondi hors plage entière sûre.": "Vérifiez le montant avant arrondi sur votre justificatif.",
  "Arrondi de TVA infracentime non documenté dans le dossier.": "Faites confirmer le montant de TVA arrondi sur la facture.",
  "stale-source": "La source doit être vérifiée de nouveau avant de chiffrer ce poste.",
};
export const copy = {
  futureTitle: "Une date constatée ne peut pas être future. Choisissez « Prévue » ou corrigez la date.",
  copyLink: "Copier le lien",
  copied: "Lien copié.",
  copyManually: "Sélectionnez le lien pour le copier manuellement.",
  publication: "Date et version du calcul",
  simulator: "Vérifier sur le simulateur officiel",
  refundNote: "Le remboursement se demande après paiement et ne réduit pas la somme à avancer.",
  family: "Remboursement familial éventuel",
  afterTitle: "Après l’immatriculation",
  excluded: "Postes hors du sous-total",
  included: "Postes inclus dans le sous-total",
  partial: "Estimation partielle. Seuls les montants calculés entrent dans le sous-total.",
  notProvided: "Non renseigné",
  noneCalculated: "Aucun poste calculé",
  subtotal: "Sous-total des postes connus",
  unknown: "Non calculé",
  askEstimate: "Non calculé · Estimation à demander",
  outsideHeading: "Situation hors périmètre",
  total: "Total des frais à avancer",
  estimate: "Votre estimation",
  shareLink: "Lien à copier",
  openForm: "Renseigner mon achat",
  quoteScope: "Devis limité à ce poste.",
  invalidQuote: "Renseignez la date du devis et son montant en euros.",
  quoteDate: "Date sur le devis",
  quoteAmount: "Montant du devis (€)",
  noExpense: "Absence de frais confirmée sur pièce",
  datedQuote: "Devis daté en euros",
  getQuote: "Devis à obtenir",
  expenses: "Devis et frais annexes",
  shared: "Caractéristiques partagées chargées. Complétez votre situation avant le calcul.",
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
const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
export const money = (cents: number) => euro.format(cents / 100);
export const importDate = (date: string) => formatCivilDate(date).replace(/^1 /u, "1er ");

export function formulaLabel(formula: string) {
  return formula
    .replace(/(\d+(?:,\d+)?) €/gu, (_, value: string) => euro.format(Number(value.replace(",", "."))))
    .replace(/(\d+) centimes/gu, (_, value: string) => money(Number(value)))
    .replace(/\b[A-Za-z]+(?:-[A-Za-z]+)?\b/gu, term => formulaTerms[term] ?? term)
    .replace(/(\d+)\.(\d+)/gu, "$1,$2");
}

export function publicationLabel(publication: string) {
  const version = /@(\d{4}-\d{2}-\d{2})\.(\d+)$/u.exec(publication);
  return version ? "Barème vérifié le " + importDate(version[1]!) + " · version " + version[2] : "Version à confirmer.";
}

export function reasonLabel(reason: string, post: ImportPostKey | "refund", facts: ImportFacts) {
  const missing = /^Version absente pour \S+ au (\d{4}-\d{2}-\d{2})$/u.exec(reason);
  if (missing) return "Faites confirmer les règles applicables le " + importDate(missing[1]!) + " auprès du service compétent.";
  if (reason === "power-unknown" && !(facts.vinMatches && "value" in facts.vinMatches && facts.vinMatches.value)) {
    return reasons["Rapprocher le VIN des pièces techniques."]!;
  }
  if (reason === "Y1/Y5 du WW non établis (D3), ou séquence inconnue." && !facts.ww) {
    return "Indiquez si un certificat provisoire WW a été délivré.";
  }
  if (reason === "Obtenir le P.6 français ou les émissions homologuées.") {
    return facts.reception && "value" in facts.reception && facts.reception.value === "non-eu"
      ? "Relevez la puissance fiscale française en P.6."
      : "Relevez les émissions de CO₂ homologuées sur le certificat de conformité.";
  }
  if (post === "wwY4" && reason === "Qualifier la séquence de titres et la délivrance.") {
    return "Indiquez si un WW taxable a été délivré et, dans ce cas, à quelle date.";
  }
  if (post === "ct" && reason.startsWith("Obtenir un devis")) {
    return "Vérifiez la date du dépôt, le procès-verbal et la contre-visite éventuelle ou demandez un devis daté en euros.";
  }
  return reasons[reason] ?? "Vérifiez les justificatifs de ce poste auprès du service compétent.";
}

export function articleLabel(article: string) {
  return article.replace("DGFiP", "Direction générale des finances publiques")
    .replace("GebOSt", "Barème allemand des frais d’immatriculation");
}
