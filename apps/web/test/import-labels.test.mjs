import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { importSources } from "@auto-world/fiscal-rules";
import { articleLabel, formulaLabel, reasonLabel, reasons } from "../.test-dist/src/app/importation/import-labels.js";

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
    assert.doesNotMatch(reasonLabel(reason, "TVA française"), internal);
  }
  for (const [id, source] of Object.entries(importSources)) {
    const label = reasonLabel("Version absente pour " + id + " au 2026-10-01", "Taxe régionale");
    assert.match(label, /Taxe régionale.*1er octobre 2026/u);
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
