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

test("les montants acceptent les groupes de trois chiffres et une virgule décimale", () => {
  for (const space of [" ", "\u00a0", "\u202f"]) {
    assert.equal(cents("15" + space + "000"), 1500000);
    assert.equal(cents("15" + space + "000,50"), 1500050);
  }
  for (const invalid of ["15 00", "1 00 000", "15000, 50"]) assert.equal(cents(invalid), undefined);
});

test("une délivrance future doit être déclarée comme prévue", () => {
  const title = {titleDate:"2027-01-02",titleTiming:"actual"};
  assert.match(fieldError("titleDate", title, today), /future/u);
  assert.equal(fieldError("titleDate", {...title,titleTiming:"planned"}, today), undefined);
});

test("dossiers DEFR du premier titre français depuis la saisie", async () => {
  const { estimateImportDeFr } = await import("@auto-world/fiscal-rules");
  const dec = "2026-12-02";
  const first = date => ({firstRegistration:date, firstService:date});
  const common = {
    ...first("2025-12-02"), corridor:"de-fr-private-m1", delivery:dec, transfer:dec, titleDate:dec,
    application:dec, shipment:dec, quitusRequest:dec, title:"permanent", titleTiming:"actual", ww:"absent",
    homeRegion:"ARA", department:"69", deliveryKm:"25000", seller:"private", vatVehicle:"yes", euCirculation:"yes",
    foreignVatToCorrect:"no", vinMatches:"yes", conformity:"provided", exportPlate:"no", reception:"eu-complete",
    cycle:"wltp", co2Gkm:"102", massKg:"1499", energy:"essence", powerCv:"5", accessible:"no",
    disabilityExempt:"no", dependentChildren:"0",
  };
  const heavy = {co2Gkm:"113", massKg:"1609"};
  const south = {homeRegion:"PAC", department:"06"};
  const invoice = {seller:"professional-normal", netEuroCents:"15 000"};
  const jan = "2027-01-02";
  const next = {...first("2026-01-02"), titleTiming:"planned", titleDate:jan, delivery:jan, shipment:jan,
    qualifiedTitleKm:"25000", co2Gkm:"110", massKg:"1509"};
  // Oracles de docs/fiscal/import-de-fr/reference-cases.md, en centimes.
  for (const [id, overrides, vat, co2, mass, subtotal] of [
    ["01",{},0,0,0,22876], ["02",{seller:"professional-margin"},0,0,0,22876],
    ["03",{...south,seller:"professional-normal"},0,0,0,31376],
    ["04",{...invoice,...first("2026-10-02")},300000,0,0,322876], ["05",{deliveryKm:"6000"},null,0,0,22876],
    ["06",first("2026-06-02"),null,0,0,22876], ["07",heavy,0,4400,8800,36076],
    ["08",{...first("2020-01-01"),cycle:"nedc",co2Gkm:"110",ctReport:"2026-10-01",ctRetestRequired:"no"},0,2600,0,25476],
    ["09",{reception:"non-eu",presentation:dec,conformity:"rti-general"},0,352000,0,383566],
    ["10",{...first("2026-01-02"),co2Gkm:"192",massKg:"1509"},0,7040000,0,7062876], ["11",{...south,energy:"EL"},0,0,0,31376],
    ["12",{...heavy,dependentChildren:"3",seats:"5",familyIntervalEligible:"yes"},0,4400,8800,36076],
    ["13",{cycle:"",co2Gkm:"113"},0,null,0,22876], ["14",{...first("2025-12-31"),co2Gkm:"110"},0,0,0,22876],
    ["15",{...first("2026-01-01"),co2Gkm:"110"},0,8800,0,31676], ["16",{ww:"issued-taxable",wwDate:"2026-12-01"},0,0,0,23976],
    ["17",{title:"ordinary-cpi-identical-final",cpiRegion:"ARA",shipment:"2026-12-06"},0,0,0,22876],
    ["18",next,0,8700,8700], ["19",{...next,...invoice,...first("2026-07-02"),co2Gkm:"102",massKg:"1499"},300000,0,0],
    ["20",{...next,...first("2027-01-01"),titleDate:"2027-02-01",shipment:"2027-02-01",co2Gkm:"105",qualifiedTitleKm:"1000"},null,9700,9700],
    ["24",{...next,...invoice,deliveryKm:"6000",co2Gkm:"102",massKg:"1499"},300000,0,0],
  ]) {
    const estimate = estimateImportDeFr(importFacts({...common,...overrides}, {}, today), today);
    for (const [key, expected] of Object.entries({vat,co2,mass})) {
      const post = estimate.posts[key];
      assert.equal(post.status, expected === null ? "not-calculated" : "calculated", id + "/" + key);
      if (expected !== null) assert.equal(post.cents, expected, id + "/" + key);
    }
    if (subtotal !== undefined) assert.equal(estimate.subtotalCents, subtotal, id);
    assert.equal(estimate.totalAdditionalCents, undefined, id);
    if (id === "12") assert.equal(estimate.familyRefund.cents, 13200);
  }
});
