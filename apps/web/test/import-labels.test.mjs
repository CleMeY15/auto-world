import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { estimateImportDeFr, importSources } from "@auto-world/fiscal-rules";
import { articleLabel, formulaLabel, publicationLabel, reasonLabel, reasons } from "../.test-dist/src/app/importation/import-labels.js";

import { importFacts } from "../.test-dist/src/app/importation/import-input.js";

const internal = /[a-z][A-Z]|centimes|D[0-9]|nº [0-9]/u;
const rawSource = new RegExp("\\b(?:" + Object.keys(importSources).join("|") + ")\\b", "u");

test("chaque raison du moteur a une explication éditoriale", () => {
  const source = file => readFileSync(new URL("../../../packages/fiscal-rules/src/" + file + ".ts", import.meta.url), "utf8");
  const codes = source("index").split("type Reason =")[1].split(";")[0];
  const inventory = [...codes.matchAll(/"([^"]+)"/gu)].map(match => match[1]);
  for (const file of ["import-facts","import-de-fr","import-formalities","import-malus"]) {
    const engine = source(file);
    for (const match of engine.matchAll(/(?:unknown\(\d+, (?:typeof outcome === "string" \? outcome : )?|outside\(|const ambiguous = )"([^"]+)"/gu)) {
      if (match[1] !== "Version absente pour ") inventory.push(match[1]);
    }
  }
  for (const reason of inventory) {
    assert.ok(Object.hasOwn(reasons, reason), reason);
    assert.doesNotMatch(reasonLabel(reason, "vat", {}), internal);
  }
  for (const [id, source] of Object.entries(importSources)) {
    const label = reasonLabel("Version absente pour " + id + " au 2026-10-01", "Y1", {});
    assert.match(label, /1er octobre 2026/u);
    assert.doesNotMatch(label, /Taxe régionale|tarif/u);
    assert.doesNotMatch(label, internal);
    assert.doesNotMatch(label, rawSource);
    assert.doesNotMatch(articleLabel(source.article) + " " + source.excerpt, internal);
  }
});

test("formules des formalités, titres, malus et remboursement", () => {
  // Familles de formules de import-formalities, import-malus et estimateRegistration.
  const formulas = [
    ...["private","professional-normal","professional-margin"].map(s => "Occasion retirée en Allemagne, TVA française additionnelle nulle (" + s + ")."),
    ...["rti-general","rti-I","rti-II"].map(route => "RTI : " + route),
    ...["accessible","disability","electric","massEnergyOld","massEnergy"].map(id => "Exonération établie : " + id),
    ...["cv","wltp"].map(method => "Barème " + method + ", assiette 120 : 15000 €. Décote 12.5 %, arrondi à l’euro."),
    "Masse imposable 1660 kg, tranches marginales : 1600 €. Décote 12 %, arrondi à l’euro. Solde du plafond : 6155600 centimes.",
    "Ligne NEDC 110 g/km", "1500000 centimes HT × 20 %.", "Téléprocédure directe gratuite.", "Pièce de conformité fournie et rapprochée.",
    "Délivrance AVDT.", "Décision d’attribution allemande.", "Mutation à quatre ans au plus.", "PV allemand recevable au dépôt.",
    "Circulation intracommunautaire ordinaire.", "Première immatriculation avant le malus masse.", "Rechargeable exonéré au millésime.",
    "Première immatriculation antérieure à 2015.", "Le CO₂ épuise le plafond commun décoté.", "Aucun nouveau fait générateur de cette taxe.",
    "Taxes avancées moins taxes après abattements pour 3 enfants.", "5 CV × (54,50 € + 14,00 €)/CV ÷ 2, arrondi à l’euro.",
    "Taxe fixe de 11,00 €, perçue une seule fois.", "Redevance de 2,76 € pour l’envoi du titre définitif.",
  ];
  for (const raw of formulas) {
    const label = formulaLabel(raw);
    assert.doesNotMatch(label, internal);
    assert.doesNotMatch(label, rawSource);
    assert.doesNotMatch(label, /private|professional-|rti-/u);
  }
  assert.equal(formulaLabel("1500000 centimes HT × 20 %."), "15\u202f000,00\u00a0€ HT × 20 %.");
  assert.equal(formulaLabel("Solde du plafond : 6155600 centimes."), "Solde du plafond : 61\u202f556,00\u00a0€.");
});

test("la date publique est celle de la publication, même pour un calcul ultérieur", () => {
  assert.equal(publicationLabel("de-fr-vp/ADR-0048@2026-12-07.12"), "Barème vérifié le 7 décembre 2026 · version 12");
});

const today = "2026-12-07";
const dossier = {
  corridor:"de-fr-private-m1", seller:"private", firstRegistration:"2025-12-02", firstService:"2025-12-02",
  delivery:today, transfer:today, title:"permanent", titleTiming:"actual", titleDate:today, application:today,
  shipment:today, quitusRequest:today, ww:"absent", homeRegion:"ARA", department:"69", deliveryKm:"25000",
  vatVehicle:"yes", euCirculation:"yes", foreignVatToCorrect:"no", vinMatches:"yes", conformity:"provided",
  exportPlate:"no", reception:"eu-complete", cycle:"wltp", co2Gkm:"113", massKg:"1609", energy:"essence",
  powerCv:"5", accessible:"no", disabilityExempt:"no", dependentChildren:"0",
};

for (const [post, changes, reason, explanation] of [
  ["vat",{corridor:""},"Confirmer le corridor de l’opération.",/situation/u],
  ["vat",{delivery:""},"Établir la livraison, le régime du vendeur, le trajet UE, le transport et la qualification du véhicule.",/livraison/u],
  ["vat",{deliveryKm:"6000"},"Vérifier le compteur, la borne d’âge et le quantième des six mois.",/kilométrage/u],
  ["vat",{foreignVatToCorrect:"yes"},"Faire rectifier la TVA étrangère avant liquidation.",/rectifier/u],
  ["vat",{deliveryKm:"4000"},"Obtenir la facture simple hors taxe en euros et rectifier une TVA étrangère ou une mention de marge.",/hors taxe/u],
  ["vat",{deliveryKm:"4000",netEuroCents:"12,01"},"Arrondi de TVA infracentime non documenté dans le dossier.",/arrondi/u],
  ["customs",{delivery:""},"Établir la circulation intracommunautaire ordinaire.",/livraison/u],
  ["quitus",{department:""},"Canal de dépôt à établir ou tarif du courriel inconnu.",/département/u],
  ["quitus",{quitusRequest:"2026-08-01"},"Canal et tarif historiques non établis.",/date/u],
  ["conformity",{application:""},"Vérifier la pièce de conformité au dépôt.",/dépôt/u],
  ["conformity",{conformity:""},"Obtenir voie de conformité, annexe et date de présentation.",/procédure/u],
  ["conformity",{conformity:"avdt",presentation:"2026-12-01"},"Première date du tarif AVDT inconnue.",/attestation/u],
  ["ct",{transfer:""},"Établir l’âge au moment de la cession.",/cession/u],
  ["ct",{firstService:"2018-01-01"},"Obtenir un devis daté en euros ou confirmer l’absence de frais.",/contre-visite/u],
  ["exportDecision",{},"Aucune plaque export demandée.",/plaque export/u],
  ["exportDecision",{exportPlate:"yes"},"Décision export ou version tarifaire à établir.",/attribution/u],
  ["transport",{},"Obtenir un devis daté en euros ou confirmer l’absence de frais.",/devis daté/u],
  ["Y1",{titleDate:""},"Qualifier la séquence de titres et la délivrance.",/date de délivrance/u],
  ["Y1",{homeRegion:""},"region-unknown",/région/u],
  ["Y1",{vinMatches:"no"},"power-unknown",/numéro de série/u],
  ["Y1",{vinMatches:""},"power-unknown",/numéro de série/u],
  ["Y1",{powerCv:""},"power-unknown",/puissance fiscale/u],
  ["Y1",{energy:""},"energy-unknown",/énergie/u],
  ["Y1",{firstRegistration:""},"first-registration-invalid",/première immatriculation/u],
  ["Y2",{},"VP M1 hors champ de Y2.",/taxe de transport/u],
  ["wwY4",{},"Aucun WW.",/certificat provisoire/u],
  ["wwY4",{ww:"issued-taxable"},"Qualifier la séquence de titres et la délivrance.",/WW taxable/u],
  ["wwY5",{ww:"issued-taxable"},"Y1/Y5 du WW non établis (D3), ou séquence inconnue.",/provisoire WW/u],
  ["co2",{title:""},"Qualifier la séquence des titres permanents.",/type de titre français demandé/u],
  ["co2",{titleTiming:""},"Dates d’immatriculation et de délivrance à établir.",/prévue ou constatée/u],
  ["co2",{vinMatches:"no"},"Rapprocher le VIN des pièces techniques.",/numéro de série/u],
  ["co2",{energy:""},"Énergie homologuée nécessaire.",/énergie/u],
  ["co2",{accessible:""},"Établir le droit personnel ou l’accessibilité.",/accessibilité/u],
  ["co2",{cycle:""},"Établir la réception et le cycle homologué.",/cycle/u],
  ["co2",{co2Gkm:""},"Obtenir le P.6 français ou les émissions homologuées.",/émissions/u],
  ["co2",{cycle:"nedc",co2Gkm:"113"},"Cellule NEDC historique absente du dossier.",/NEDC/u],
  ["co2",{firstRegistration:"2019-01-01"},"Dates incompatibles avec la réception WLTP présentée.",/cycle/u],
  ["mass",{massKg:""},"Obtenir la masse en service G.",/rubrique G/u],
  ["wwY5",{ww:""},"Y1/Y5 du WW non établis (D3), ou séquence inconnue.",/si un certificat/u],
  ["co2",{reception:"non-eu",powerCv:""},"Obtenir le P.6 français ou les émissions homologuées.",/P.6/u],
  ["co2",{firstRegistration:"2024-02-29",titleDate:"2026-03-01",co2Gkm:"150"},"Convention de fin de mois décisive pour la tranche de décote.",/fin de mois/u],
  ["co2",{firstRegistration:"2023-01-01",titleDate:"2024-12-01"},"Version de liquidation antérieure non couverte.",/barème/u],
  ["co2",{titleDate:"2027-01-01",titleTiming:"planned"},"Obtenir le kilométrage cumulé qualifié à la délivrance et un âge positif.",/kilométrage/u],
  ["co2",{energy:"E85",co2Gkm:"192"},"Arrondi de l’assiette E85 décisif à établir.",/superéthanol/u],
  ["mass",{energy:"fuel-hybrid"},"Obtenir la qualification hybride et l’autonomie urbaine homologuée.",/autonomie/u],
  ["mass",{energy:"fuel-hybrid",externallyRechargeable:"yes",urbanRangeKm:"60",electricKw:"29"},"Catégories hybrides concurrentes : vérifier la réception.",/hybride/u],
  ["mass",{firstRegistration:"2026-01-01",titleDate:"2026-02-01",energy:"fuel-hybrid",externallyRechargeable:"no"},"Ancienne rédaction hybride de ce millésime à vérifier.",/motorisation hybride/u],
  ["mass",{firstRegistration:"2027-01-01",titleDate:"2027-02-01",titleTiming:"planned",energy:"fuel-hybrid",externallyRechargeable:"no"},"Puissance électrique de propulsion à établir.",/puissance électrique/u],
  ["mass",{cycle:"nedc",co2Gkm:"110"},"Plafond masse à établir avec le barème CO₂ WLTP ou CV.",/plafond/u],
  ["mass",{firstRegistration:"2025-03-01",titleDate:"2025-04-01",massKg:"5000"},"Ordre des arrondis décisif au plafond commun.",/arrondis/u],
  ["Y1",{homeRegion:"IDF",titleDate:"2027-01-01",titleTiming:"planned"},"coverage-gap",/barème/u],
  ["Y1",{homeRegion:"HDF",firstRegistration:"2016-02-29",titleDate:"2026-02-28"},"leap-anniversary",/29 février/u],
  ["refund",{},"Conditions familiales non remplies.",/enfants/u],
  ["refund",{dependentChildren:"3"},"Vérifier enfants, sièges et délai du foyer.",/places/u],
  ["refund",{dependentChildren:"3", seats:"5",familyIntervalEligible:"yes",cycle:""},"Liquider les deux taxes avant et après abattements familiaux.",/deux malus/u],
]) test(post + " · " + JSON.stringify(changes) + " → " + reason, () => {
  const facts = importFacts({...dossier,...changes}, {}, today);
  const result = estimateImportDeFr(facts, today);
  const line = post === "refund" ? result.familyRefund : result.posts[post];
  assert.equal(line.reason, reason);
  assert.match(reasonLabel(line.reason, post, facts), explanation);
});


for (const [post, input, asOf, expected, message] of [
  ["ct",{firstService:"2096-02-29",transfer:"2100-03-01"},today,"Anniversaire bissextile du véhicule à qualifier.",/29 février/u],
  ["vat",{delivery:"2027-12-08",deliveryKm:"5000",netEuroCents:"15000"},"2027-12-08","Source à revérifier après douze mois.",/règles en vigueur/u],
  ["Y5",{titleDate:"2028-01-02",titleTiming:"planned",shipment:"2028-01-02"},"2028-01-02","stale-source",/source/u],
  ["transport",{},today,"Absence de débours confirmée sur pièce.",/rien à payer/u],
  ["customs",{delivery:"2024-06-01",firstService:"2024-01-02"},today,"Version absente pour occasion au 2024-06-01",/1er juin 2024/u],
]) test(post + " · " + expected, () => {
  const facts = importFacts({...dossier,...input}, {transport:{status:"absent"}}, asOf);
  const line = estimateImportDeFr(facts, asOf).posts[post];
  assert.equal(line.reason, expected);
  assert.match(reasonLabel(line.reason, post, facts), message);
});
