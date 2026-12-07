import test from "node:test";
import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
import { importFacts, cents, fieldError, readFragment, shareFragment } from "../.test-dist/src/app/importation/import-input.js";

const today = "2026-12-07";
test("la saisie conserve les dates civiles, les inconnues, les zéros et les centimes", () => {
  const draft = { firstRegistration: "2024-02-29", delivery: "2026-02-29", netEuroCents: "15,09", deliveryKm: "0", foreignVatToCorrect: "no" };
  const facts = importFacts(draft, {}, today);
  assert.equal(facts.firstRegistration.value, draft.firstRegistration);
  assert.equal(facts.delivery, undefined);
  assert.equal(facts.firstService, undefined);
  assert.equal(facts.deliveryKm.value, 0);
  assert.equal(facts.netEuroCents.value, 1509);
  assert.equal(facts.foreignVatToCorrect.value, false);
  assert.equal(facts.euCirculation, undefined);
  for (const bad of ["","2e4","-1","12.123","0x20","9007199254740991"]) assert.equal(cents(bad), undefined);
  for (const [k,v] of Object.entries({ powerCv:"0", deliveryKm:"3.5", department:"971", title:"other", massKg:"NaN" })) {
    assert.ok(fieldError(k, { [k]: v }));
    assert.equal(importFacts({ [k]: v }, {}, today)[k], undefined);
  }
  assert.equal(importFacts({ ww:"absent", wwDate:today }, {}, today).wwDate, undefined);
});
test("un devis daté reste une estimation et une pièce absente reste inconnue", () => {
  const facts = importFacts({}, { ct:{ status:"quote", amount:"100,01", date:today }, plates:{status:"absent"}, ancillary:{status:"quote", amount:"0"} }, today);
  assert.equal(facts.ctQuote.value.cents, 10001);
  assert.equal(facts.ctQuote.observedOn, today);
  assert.equal(facts.platesQuote.value, "not-incurred");
  assert.equal(facts.ancillaryQuote, undefined);
});
test("partage versionné par liste positive sans domicile ni droits du foyer", () => {
  const hash = shareFragment({ energy:"EL", dependentChildren:"3", disabilityExempt:"yes", department:"69", pricePaidEuroCents:"15000" });
  assert.deepEqual(readFragment(hash), { energy:"EL" });
  assert.equal(readFragment(hash + "&energy=essence"), undefined);
  assert.equal(readFragment(hash.replace("jeu=", "old=")), undefined);
  assert.deepEqual(readFragment(hash + "&disabilityExempt=yes&vin=personnel"), { energy:"EL" });
});
test("adaptation et calcul local sous 5 ms sur dossier familial", async t => {
  const { estimateImportDeFr } = await import("@auto-world/fiscal-rules");
  const input = {
    corridor:"de-fr-private-m1", title:"permanent", titleTiming:"actual", titleDate:today,
    firstRegistration:"2025-12-02", energy:"essence", co2Gkm:"113", cycle:"wltp", massKg:"1609",
    vinMatches:"yes", reception:"eu-complete", accessible:"no", disabilityExempt:"no",
    dependentChildren:"3", seats:"5", familyIntervalEligible:"yes",
  };
  const start = performance.now();
  for (let i=0; i<1000; i++) estimateImportDeFr(importFacts(input, {}, today), today);
  const mean = (performance.now() - start) / 1000;
  t.diagnostic(mean.toFixed(3) + " ms par adaptation et calcul");
  assert.ok(mean < 5);
});
test("un département incompatible avec la région ne qualifie pas le quitus", () => {
  const draft = { homeRegion:"ARA", department:"75" };
  assert.match(fieldError("department", draft), /région/u);
  assert.equal(importFacts(draft, {}, today).department, undefined);
  assert.equal(fieldError("department", { homeRegion:"COR", department:"2B" }), undefined);
});
