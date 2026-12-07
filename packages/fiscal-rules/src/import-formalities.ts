import { anniversaries } from "./dates.js";
import { amount, date, evidence, integer, outside, monthAnniversaries, quote, read, unknown, type ImportFacts } from "./import-facts.js";

export function importVat(f: ImportFacts) {
  const delivery = date(f.delivery), service = date(f.firstService);
  const km = integer(f.deliveryKm), seller = read(f.seller);
  if (!delivery || !seller || read(f.pickupByBuyer) !== true || read(f.vatVehicle) !== true || read(f.euCirculation) !== true) {
    return unknown(1, "Établir la livraison, le régime du vendeur, le trajet UE, le transport et la qualification du véhicule.");
  }
  if ((f.firstService && read(f.firstService) !== undefined && !service) || (service && service > delivery)) return unknown(1, "Mise en service postérieure à la livraison : vérifier les pièces.");
  const ends = service && monthAnniversaries(service, 6);
  const cibs = delivery >= "2027-01-01";
  const law = cibs ? "cibs" : "cgi";
  const newByKm = km !== undefined && (km < 6000 || (cibs && km === 6000));
  // Neuf avec la borne la plus précoce ou occasion après la plus tardive.
  const isNew = newByKm || (ends && (delivery < ends[0] || (cibs && delivery === ends[0])));
  if (!isNew && !(km !== undefined && km > 6000 && ends && delivery > ends[1])) {
    return evidence(unknown(1, "Vérifier le compteur, la borne d’âge et le quantième des six mois."), delivery, law);
  }
  if (read(f.foreignVatToCorrect) === true) return unknown(1, "Faire rectifier la TVA étrangère avant liquidation.");
  if (!isNew) return evidence(amount(0, "Occasion retirée en Allemagne, TVA française additionnelle nulle (" + seller + ")."),
    delivery, law, seller === "private" ? "occasion" : "reseller");
  const base = integer(f.netEuroCents);
  if (seller === "professional-margin" || read(f.foreignVatToCorrect) !== false || base === undefined) {
    return unknown(1, "Obtenir la facture simple hors taxe en euros et rectifier une TVA étrangère ou une mention de marge.");
  }
  if (base % 5 !== 0) return unknown(1, "Arrondi de TVA infracentime non documenté dans le dossier.");
  return evidence(amount(base / 5, `${base} centimes HT × 20 %.`), delivery, law,
    ...(cibs ? ["taxBase","cibsRate"] as const : ["invoice","cgiRate"] as const));
}

function quitus(f: ImportFacts) {
  const request = date(f.quitusRequest), dept = read(f.department);
  if (!request || !dept || !["06","44","57","59","62","67","69","75"].includes(dept)) {
    return unknown(2, "Canal de dépôt à établir ou tarif du courriel inconnu.");
  }
  if (request < "2026-10-20") return unknown(2, "Canal et tarif historiques non établis.");
  return evidence(amount(0, "Téléprocédure directe gratuite."), request, "departments", "quitus");
}
function conformity(f: ImportFacts) {
  const route = read(f.conformity);
  if (route === "provided") {
    const deposit = date(f.application);
    return deposit && read(f.vinMatches) === true ? evidence(amount(0, "Pièce de conformité fournie et rapprochée."), deposit, "documents")
      : unknown(3, "Vérifier la pièce de conformité au dépôt.");
  }
  const on = date(f.presentation);
  if (!on || !route) return unknown(3, "Obtenir voie de conformité, annexe et date de présentation.");
  if (route === "avdt") return on < "2026-12-07" ? unknown(3, "Première date du tarif AVDT inconnue.")
    : evidence(amount(6738, "Délivrance AVDT."), on, "avdt");
  const fee = { "rti-general": 8690, "rti-I": 17379, "rti-II": 26069 }[route];
  return evidence(amount(fee, "RTI : " + route), on, "rti");
}
function exportDecision(f: ImportFacts) {
  const requested = read(f.exportPlate);
  if (requested === false) return outside("Aucune plaque export demandée.");
  const on = date(f.exportDecisionDate);
  if (!requested || !on || on < "2026-12-07") return unknown(3, "Décision export ou version tarifaire à établir.");
  return evidence(amount(3140, "Décision d’attribution allemande."), on, "exportPlate");
}
function inspection(f: ImportFacts) {
  const first = date(f.firstService), transfer = date(f.transfer), deposit = date(f.application);
  if (!first || !transfer || transfer < first) return unknown(3, "Établir l’âge au moment de la cession.");
  const [early,late] = anniversaries(first, 4);
  if (transfer <= early) return evidence(amount(0, "Mutation à quatre ans au plus."), transfer, "ct");
  if (transfer <= late && early !== late) return unknown(3, "Anniversaire bissextile du véhicule à qualifier.");
  const report = date(f.ctReport), retest = read(f.ctRetestRequired);
  if (report && deposit && report <= deposit && deposit < monthAnniversaries(report, 6)[0]
      && (retest === false || (retest && deposit < monthAnniversaries(report, 2)[0]))) {
    return evidence(amount(0, "PV allemand recevable au dépôt."), deposit, "ct", "ctEU");
  }
  return quote(f.ctQuote);
}
export function formalities(f: ImportFacts) {
  const delivery = date(f.delivery);
  return {
    vat: importVat(f),
    customs: delivery && read(f.euCirculation) === true ? evidence(amount(0, "Circulation intracommunautaire ordinaire."), delivery, "occasion")
      : unknown(1, "Établir la circulation intracommunautaire ordinaire."),
    quitus: quitus(f), conformity: conformity(f), ct: inspection(f), exportDecision: exportDecision(f),
    plates: quote(f.platesQuote), transport: quote(f.transportQuote), ancillary: quote(f.ancillaryQuote),
  };
}
