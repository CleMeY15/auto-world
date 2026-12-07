import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { estimateImportDeFr, importSources, isCivilDate } from "../dist/index.js";

const dec = "2026-12-02", jan = "2027-01-02";
const common = {
  corridor: "de-fr-private-m1", firstRegistration: "2025-12-02", firstService: "2025-12-02",
  delivery: dec, transfer: dec, titleDate: dec, application: dec, shipment: dec, quitusRequest: dec,
  title: "permanent", ww: "absent", history: "first-permanent", homeRegion: "ARA", department: "69",
  deliveryKm: 25000, seller: "private", vatVehicle: true, pickupByBuyer: true, euCirculation: true,
  foreignVatToCorrect: false, vinMatches: true, conformity: "provided", exportPlate: false, reception: "eu-complete",
  cycle: "wltp", co2Gkm: 102, massKg: 1499, energy: "essence", powerCv: 5, accessible: false,
  disabilityExempt: false, dependentChildren: 0,
};
function facts(overrides) {
  return Object.fromEntries(Object.entries({ ...common, ...overrides }).map(([k,value]) =>
    [k, value === undefined ? { unknown: "Pièce absente" } : { value, evidence: "pièce fictive " + k,
      observedOn: k === "qualifiedTitleKm" ? overrides.titleDate ?? dec : dec }]));
}
const run = (overrides = {}, asOf = "2026-12-07") => estimateImportDeFr(facts(overrides), asOf);
const first = d => ({ firstRegistration: d, firstService: d });
const south = { homeRegion: "PAC", department: "06" };
const invoice = { seller: "professional-normal", netEuroCents: 1500000 };
const heavy = { co2Gkm: 113, massKg: 1609 };
// ADR-0048, reference-cases.md. Oracle en centimes : TVA, Y1, CO₂, masse, sous-total.
const records = [
  ["01", {}, 0,21500,0,0,22876],
  ["02", { seller: "professional-margin" }, 0,21500,0,0,22876],
  ["03", { seller: "professional-normal", ...south }, 0,30000,0,0,31376],
  ["04", { ...invoice, ...first("2026-10-02") }, 300000,21500,0,0,322876],
  ["05", { deliveryKm: 6000 }, null,21500,0,0,22876],
  ["06", { ...first("2026-06-02") }, null,21500,0,0,22876],
  ["07", heavy, 0,21500,4400,8800,36076],
  ["08", { ...first("2020-01-01"), cycle: "nedc", co2Gkm: 110, ctReport: "2026-10-01", ctRetestRequired: false }, 0,21500,2600,0,25476],
  ["09", { reception: "non-eu", presentation: dec, conformity: "rti-general" }, 0,21500,352000,0,383566],
  ["10", { ...first("2026-01-02"), co2Gkm: 192, massKg: 1509 }, 0,21500,7040000,0,7062876],
  ["11", { ...south, energy: "EL" }, 0,30000,0,0,31376],
  ["12", { ...heavy, dependentChildren: 3, seats: 5, familyIntervalEligible: true }, 0,21500,4400,8800,36076],
  ["13", { cycle: undefined, co2Gkm: 113 }, 0,21500,null,0,22876],
  ["14", { ...first("2025-12-31"), co2Gkm: 110 }, 0,21500,0,0,22876],
  ["15", { ...first("2026-01-01"), co2Gkm: 110 }, 0,21500,8800,0,31676],
  ["16", { ww: "issued-taxable", wwDate: "2026-12-01" }, 0,21500,0,0,23976],
  ["17", { title: "ordinary-cpi-identical-final", cpiRegion: "ARA", shipment: "2026-12-06" }, 0,21500,0,0,22876],
];
function check(post, cents) {
  assert.equal(post.status, cents === null ? "not-calculated" : "calculated", JSON.stringify(post));
  if (cents !== null) assert.equal(post.cents, cents);
}
for (const [id, input, vat, y1, co2, mass, subtotal] of records) test("DEFR-" + id, () => {
  const result = run(input);
  const p = result.posts;
  for (const [post, expected] of [[p.vat,vat],[p.Y1,y1],[p.co2,co2],[p.mass,mass],[p.Y4,1100],[p.Y5,276],
    [p.conformity,id === "09" ? 8690 : 0],[p.ct,0],[p.customs,0],[p.quitus,0]]) check(post,expected);
  assert.equal(result.subtotalCents, subtotal);
  assert.equal(result.totalAdditionalCents, undefined);
  assert.ok(result.unknownPosts.includes("transport"));
  if (id === "12") check(result.familyRefund,13200);
  if (id === "16") { check(p.wwY4,1100); assert.equal(p.wwY1.question,4); assert.equal(p.wwY5.question,4); }
});

const next = { ...first("2026-01-02"), titleDate: jan, delivery: jan, qualifiedTitleKm: 25000, co2Gkm: 110, massKg: 1509 };
const prior = { ...next, corridor: "later-title-witness", history: "previous-french", previousCo2: "paid", firstTechnicalModification: true,
  becameTourism: false, lostAccessibilityExemption: false };
for (const [id, input, co2, mass, vat] of [
  ["18",next,8700,8700],
  ["19",{ ...next,...invoice,...first("2026-07-02"),co2Gkm:102,massKg:1499 },0,0,300000],
  ["20",{ ...next,...first("2027-01-01"),titleDate:"2027-02-01",co2Gkm:105,qualifiedTitleKm:1000 },9700,9700],
  ["21",{ ...prior,previousMass:"zero-cap" },0,0],
  ["22",{ ...prior,previousMass:"zero-rate" },0,8700],
  ["23",{ ...prior,previousMass:"zero-rate",titleDate:"2026-02-02" },0,0],
  ["24",{ ...next,...invoice,deliveryKm:6000,co2Gkm:102,massKg:1499 },0,0,300000],
]) test("DEFR-" + id, () => {
  const p = run(input).posts;
  check(p.co2,co2); check(p.mass,mass);
  if (vat !== undefined) check(p.vat,vat);
});

test("questions 1 à 8 : suspendre le poste affecté", () => {
  for (const [q,k,f] of [
    [1,"vat",{ pickupByBuyer:false }],[2,"quitus",{ department:"13" }],[3,"conformity",{ conformity:undefined }],
    [4,"Y1",{ title:"ordinary-cpi-identical-final" }],[5,"co2",{ cycle:undefined }],
    [6,"co2",{ ...heavy,disabilityExempt:undefined }],[7,"mass",{ ...next,qualifiedTitleKm:undefined }],
    [8,"mass",{ ...prior,previousMass:undefined }],
  ]) assert.equal(run(f).posts[k].question,q);
});
test("sources de la publication", () => {
  for (const s of Object.values(importSources)) {
    assert.match(s.url,/^https:\/\//); assert.ok(s.article && s.excerpt);
    for (const d of [s.consultedOn,s.coveredFrom]) assert.ok(isCivilDate(d));
    for (const d of [s.effectiveFrom,s.effectiveTo]) assert.ok(d === null || isCivilDate(d));
  }
});
test("budget de calcul en mémoire (moyenne sur 1000 dossiers)", t => {
  const fixture = facts(records[11][1]);
  for (let i=0;i<100;i++) estimateImportDeFr(fixture,dec);
  const start = performance.now();
  for (let i=0;i<1000;i++) estimateImportDeFr(fixture,dec);
  const ms = (performance.now()-start)/1000;
  t.diagnostic(ms.toFixed(3) + " ms/dossier familial");
  assert.ok(ms < 5);
});

test("TVA aux deux bornes, critère alternatif et date propre de livraison", () => {
  for (const [delivery, km, service, expected] of [
    ["2026-12-31",5999,"2026-01-01",300000],["2026-12-31",6000,"2026-01-01",null],
    ["2027-01-01",6000,"2026-01-01",300000],["2026-12-02",6001,"2026-01-01",0],
    ["2026-12-30",6000,"2026-06-30",null],["2026-12-29",6000,"2026-06-30",300000],
    ["2027-01-01",6001,"2026-07-01",300000],["2027-01-01",5999,undefined,300000],
  ]) check(run({ ...invoice, delivery, deliveryKm:km, firstService:service }).posts.vat,expected);
});
test("décote annuelle, septième mois, puis mois glissants dès mars 2025", () => {
  for (const [titleDate, expected] of [["2025-02-26",5000],["2025-02-27",4500],["2025-02-28",4500],["2025-03-01",4600]]) {
    check(run({ ...first("2024-08-27"),titleDate,co2Gkm:118 }).posts.co2,expected);
  }
});
test("millésime aux ruptures 2025–2028, pas de propagation de la table 2027", () => {
  for (const [d, expected, method] of [
    ["2025-02-28",3250,"cv2024"],["2025-03-01",4000,"cv2025"],["2025-12-31",4000,"cv2025"],
    ["2026-01-01",4750,"cv2026"],["2026-12-31",4750,"cv2026"],["2027-01-01",5500,"cv2027"],
    ["2027-12-31",5500,"cv2027"],["2028-01-01",null,null],
  ]) {
    const titleDate = d === "2027-12-31" || d === "2028-01-01" ? "2028-01-02" : jan;
    const p = run({ ...first(d), titleDate, qualifiedTitleKm: 100, reception:"non-eu" }).posts.co2;
    if (expected === null) check(p,null);
    else { assert.equal(p.liquidation.baseCents,expected*100); assert.ok(p.rules.some(r=>r.source===method)); }
  }
});
test("régime 2026 rétroactif, 2027 et 2028 par taxe", () => {
  for (const [d,why,pay] of [
    ["2025-12-31","zero-rate",null],["2026-01-01","zero-rate",0],["2026-02-19","zero-rate",0],
    ["2026-02-20","zero-rate",0],["2026-12-31","zero-rate",0],["2027-01-01","zero-rate",true],
    ["2027-12-31","zero-cap",0],["2028-01-01","zero-cap",true],["2028-01-01","zero-refund",0],
  ]) {
    const p = run({ ...prior,...first("2025-01-01"),massKg:1609,titleDate:d,previousMass:why }).posts;
    if (pay === true) assert.ok(p.mass.cents>0); else check(p.mass,pay);
    if (pay !== null) check(p.co2,0);
  }
});
test("preuve d’usage, âge nul, VIN, NEDC partiel et plafond atypique", () => {
  check(run({ ...next,replacementOdometerUnresolved:true }).posts.co2,null);
  check(run({ ...next,...first(jan),co2Gkm:150 }).posts.co2,null);
  const mismatch = run({ ...heavy,vinMatches:false }).posts;
  check(mismatch.co2,null); check(mismatch.Y1,null); check(mismatch.Y4,1100);
  check(run({ ...heavy,cycle:"nedc",co2Gkm:111 }).posts.co2,null);
  const atypical = run({ ...heavy,cycle:"nedc",co2Gkm:110 }).posts;
  check(atypical.co2,4400); check(atypical.mass,null);
});
test("sources périmées, formalités historiques, estimations et total exact", () => {
  const expiry = { ...invoice,deliveryKm:5000 };
  check(run({ ...expiry,delivery:"2027-12-07" },"2027-12-07").posts.vat,300000);
  check(run({ ...expiry,delivery:"2027-12-08" },"2027-12-08").posts.vat,null);
  for (const [route,expected] of [["rti-general",8690],["rti-I",17379],["rti-II",26069],["avdt",6738]]) {
    check(run({ conformity:route,presentation:"2026-12-07" }).posts.conformity,expected);
  }
  check(run({ conformity:"avdt",presentation:"2026-12-06" }).posts.conformity,null);
  check(run({ exportPlate:true,exportDecisionDate:"2026-12-07" }).posts.exportDecision,3140);
  check(run({ exportPlate:true,exportDecisionDate:"2026-12-06" }).posts.exportDecision,null);
  const expenses = { transportQuote:"not-incurred",platesQuote:"not-incurred",ancillaryQuote:"not-incurred" };
  assert.equal(run(expenses).totalAdditionalCents,22876);
  assert.equal(run(expenses).totalLandedCents,undefined);
  assert.equal(run({ ...expenses,pricePaidEuroCents:1500000 }).totalLandedCents,1522876);
  const estimate = run({ ...expenses,transportQuote:{ cents:12500,assumptions:"plateau, devis TTC" } });
  assert.equal(estimate.totalAdditionalCents,undefined); assert.equal(estimate.subtotalCents,22876);
  assert.deepEqual(estimate.estimated,["transport"]); assert.equal(estimate.posts.transport.quotedOn,dec);
});

test("plafond actif à la demi-unité : seul le malus masse est suspendu", () => {
  // 50 € × 97 % = 48,50 → 49. 70 000 × 97 % = 67 900.
  // 67 900 − 49 = 67 851, mais 67 851,50 arrondis donnent 67 852.
  const p = run({ ...first("2025-03-01"),titleDate:"2025-04-01",co2Gkm:113,massKg:5000 }).posts;
  check(p.co2,4900); assert.equal(p.mass.question,6);
});
test("masse par tranches inclusives, énergie et famille", () => {
  for (const [kg,euros] of [[1599,0],[1600,10],[1799,2000],[1800,2015],[1900,3520],[2000,5525],[2100,8030]]) {
    check(run({ massKg:kg }).posts.mass,Math.round(euros*0.88)*100);
  }
  check(run({ ...heavy,energy:"E85" }).posts.Y1,21500);
  const family = run({ ...heavy,dependentChildren:3,seats:5 });
  assert.equal(family.familyRefund.question,6); check(family.posts.mass,8800);
});
test("délivrance avant/après mars 2026 et millésime hybride avant/après juillet", () => {
  for (const titleDate of ["2026-02-28","2026-03-01"]) {
    const p = run({ ...heavy,energy:"fuel-hybrid",externallyRechargeable:true,urbanRangeKm:51,electricKw:60,titleDate }).posts;
    check(p.mass,0); assert.ok(p.mass.rules.some(r=>r.source===(titleDate<"2026-03-01"?"massEnergyOld":"massEnergy")));
  }
  for (const d of ["2026-06-30","2026-07-01","2026-12-31","2027-01-01"]) {
    const p = run({ ...first(d),titleDate:"2027-02-01",qualifiedTitleKm:0,energy:"fuel-hybrid",
      externallyRechargeable:false,electricKw:29,massKg:1509 }).posts.mass;
    if (d < "2027-01-01") check(p,0); else check(p,9700);
  }
});

test("décote forfaitaire aux deux extrémités de chaque tranche", () => {
  const ageBands = [[1,3,3],[4,6,6],[7,9,9],[10,12,12],[13,18,16],[19,24,20],[25,36,28],
    [37,48,33],[49,60,38],[61,72,43],[73,84,48],[85,96,53],[97,108,58],[109,120,64],[121,132,70],
    [133,144,76],[145,156,82],[157,168,88],[169,180,94],[181,182,100]];
  // Ancrer les âges longs sur un millésime documenté. La décote se lit aussi
  // pour un titre futur avec compteur attesté nul (usage additionnel nul).
  for (const [low,high,percent] of ageBands) {
    for (const months of [low,high]) {
      const start = "2025-03-01";
      const titleDate = new Date(Date.UTC(2025,2+months,1)).toISOString().slice(0,10);
      const result = run({ ...first(start), titleDate, qualifiedTitleKm:0, ...heavy });
      assert.equal(result.discount.percent,percent);
    }
  }
});
test("usage annuel 2027, bas et haut de chaque tranche", () => {
  for (const [km,points] of [[20000,0],[20001,1],[25000,1],[25001,1.5],[30000,1.5],[30001,2],
    [35000,2],[35001,2.5],[40000,2.5],[40001,3],[45000,3],[45001,3.5]]) {
    assert.equal(run({ ...next,qualifiedTitleKm:km }).discount.percent,12+points);
  }
  const f = facts(next);
  f.qualifiedTitleKm.observedOn = dec;
  assert.equal(estimateImportDeFr(f,jan).posts.co2.question,7);
});
test("attestations, dates de CT et de contre-visite", () => {
  const vehicle = { ...first("2022-12-01"), ctReport:"2026-06-02",ctRetestRequired:false };
  check(run(vehicle).posts.ct,null);
  check(run({ ...vehicle,ctReport:"2026-06-03" }).posts.ct,0);
  check(run({ ...vehicle,ctReport:"2026-10-02",ctRetestRequired:true }).posts.ct,null);
  check(run({ ...vehicle,ctReport:"2026-10-03",ctRetestRequired:true }).posts.ct,0);
  check(run({ ...vehicle,...first("2022-12-02") }).posts.ct,0);
  check(run({ ...vehicle,ctReport:"2026-12-03" }).posts.ct,null);
});
test("TVA occasion après la bascule et CIBS à six mois plus un jour", () => {
  check(run({ ...invoice,firstService:"2026-07-01",delivery:"2027-01-02",deliveryKm:6001 }).posts.vat,0);
  check(run({ foreignVatToCorrect:true }).posts.vat,null);
});
test("masse inconnue lorsque le CO₂ épuise le plafond", () => {
  const p = run({ ...first("2026-01-02"),co2Gkm:192,massKg:undefined }).posts;
  check(p.mass,0); check(p.co2,7040000);
});
test("abattement E85 avant famille, bornes de 250 g et 12 CV", () => {
  check(run({ ...heavy,energy:"E85" }).posts.co2,0);
  assert.equal(run({ energy:"E85",co2Gkm:250 }).posts.co2.liquidation.baseCents,311900);
  assert.equal(run({ energy:"E85",co2Gkm:251 }).posts.co2.liquidation.baseCents,7000000);
  assert.equal(run({ energy:"E85",reception:"non-eu",powerCv:12 }).posts.co2.liquidation.baseCents,2575000);
  assert.equal(run({ energy:"E85",reception:"non-eu",powerCv:13 }).posts.co2.liquidation.baseCents,4800000);
});

test("décote annuelle la veille, le jour et le lendemain de chaque seuil", () => {
  const titleDates = ["2025-02-14", "2025-02-15", "2025-02-16"];
  const percentages = (registration) => titleDates.map(titleDate =>
    run({ ...first(registration), titleDate, co2Gkm: 150, massKg: 1609 }).discount.percent);
  assert.deepEqual(percentages("2024-08-15"), [0, 10, 10]);
  for (let years = 1; years <= 10; years++) {
    const percent = Math.min(100, 10 * (years + 1));
    assert.deepEqual(percentages((2025 - years) + "-02-15"), [10 * years, percent, percent]);
  }
  const { posts } = run({ ...first("2024-02-15"), titleDate: "2025-02-15", co2Gkm: 150, massKg: 1609 });
  check(posts.co2, 176400);
  check(posts.mass, 8000);
});

for (const titleDate of ["2026-03-01", "2025-02-28"]) test("décote du 29 février au " + titleDate, () => {
  const vehicle = { ...first("2024-02-29"), co2Gkm: 150, massKg: 1609 };
  // Au 2 mars, les deux conventions placent le titre dans la tranche 25–36.
  assert.equal(run({ ...vehicle, titleDate: "2026-03-02" }).posts.co2.liquidation.discountPercent, 28);
  // 13 et 14 mois arrondis relèvent tous deux de la tranche à 16 %.
  const sameBand = run({ ...vehicle, ...first("2024-01-31"), titleDate: "2025-03-01" });
  assert.equal(sameBand.posts.co2.liquidation.discountPercent, 16);
  const result = run({ ...vehicle, titleDate });
  for (const post of [result.posts.co2, result.posts.mass]) {
    check(post, null);
    assert.equal(post.question, 7);
  }
  assert.equal(result.discount, undefined);
});

test("TVA à six mois d’un quantième absent du mois de livraison", () => {
  for (const day of [29, 30, 31]) {
    const vehicle = { ...invoice, firstService: "2026-08-" + day, deliveryKm: 25000 };
    check(run({ ...vehicle, delivery: "2027-02-28" }).posts.vat, 300000);
    check(run({ ...vehicle, delivery: "2027-03-02" }).posts.vat, 0);
    check(run({ ...vehicle, delivery: "2027-03-01", deliveryKm: 6000 }).posts.vat, 300000);
    const post = run({ ...vehicle, delivery: "2027-03-01" }).posts.vat;
    check(post, null);
    assert.equal(post.question, 1);
  }
});

test("réimportation avec titre français antérieur exclue du corridor d’achat", () => {
  const input = { corridor: "de-fr-private-m1", history: "previous-french" };
  assert.equal(run(input).posts.co2.status, "out-of-scope");
  const result = run({ ...input, firstTechnicalModification: false });
  for (const post of [...Object.values(result.posts), result.familyRefund]) assert.equal(post.status, "out-of-scope");
  assert.deepEqual(result.included, []);
  for (const field of ["subtotalCents", "totalAdditionalCents", "totalLandedCents", "y3Cents", "discount"]) {
    assert.equal(result[field], undefined);
  }
});

test("le zéro CO₂ obtenu par abattement E85 cite L. 421-68", () => {
  const post = run({ co2Gkm: 113, massKg: 1609, energy: "E85" }).posts.co2;
  check(post, 0);
  assert.ok(post.rules.some(rule => rule.source === "ethanol"));
});

test("DEFR-17 rattache Y5 à la date d’expédition", () => {
  const input = records.find(([id]) => id === "17")[1];
  assert.deepEqual(run(input).posts.Y5.rules, [{ source: "title", on: input.shipment }]);
});
