import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  estimateRegistration, isCivilDate, registrationFr20261202 as publication, registrationFr20261202Original, regions, sources,
} from "../dist/index.js";

const asOf = "2026-12-02";
const declared = (value) => ({ value, provenance: "declared", confidence: "declared" });
const certificate = (value) => ({ value, provenance: "certificate", confidence: "supported" });
const event = (date, title = "definitive", extra = {}) => declared({
  title, procedure: "ordinary-transfer", date, timing: "actual", basis: "delivery", ...extra,
});
const ordinary = (region, date = asOf, first = "2021-12-02", energy = "essence", cv = 5) => ({
  corridor: declared("ordinary"), event: event(date), homeRegion: declared(region),
  firstRegistration: certificate(first), energy: certificate(energy), powerCv: certificate(cv),
});

function golden(id, facts, y1, total) {
  test(`golden — ${id}`, () => {
    const result = estimateRegistration(facts, asOf);
    assert.deepEqual(Object.values(result.posts).map(({ status, cents }) => [status, cents]),
      [["calculated", y1], ["calculated", 1100], ["calculated", 276]]);
    assert.equal(result.totalCents, total);
  });
}

// docs/fiscal/registration-fr-reference-cases.md — Deux cas par région.
for (const [region, a, totalA, b, totalB] of [
  ["ARA", 21500, 22876, 10800, 12176],
  ["BFC", 30000, 31376, 15000, 16376],
  ["BRE", 30000, 31376, 15000, 16376],
  ["CVL", 30000, 31376, 15000, 16376],
  ["COR", 26500, 27876, 13300, 14676],
  ["GES", 30000, 31376, 15000, 16376],
  ["HDF", 21500, 22876, 10800, 12176],
  ["IDF", 34500, 35876, 17200, 18576],
  ["NOR", 30000, 31376, 15000, 16376],
  ["NAQ", 29000, 30376, 14500, 15876],
  ["OCC", 29800, 31176, 14900, 16276],
  ["PDL", 25500, 26876, 12800, 14176],
  ["PAC", 30000, 31376, 15000, 16376],
]) {
  golden(`${region} A`, ordinary(region), a, totalA);
  golden(`${region} B`, ordinary(region, asOf, "2015-12-01"), b, totalB);
}

// Veille et jour du changement de tarif.
for (const [region, date, y1, total] of [
  ["CVL", "2024-12-31", 27500, 28876],
  ["CVL", "2025-01-01", 30000, 31376],
  ["BFC", "2025-06-30", 27500, 28876],
  ["BFC", "2025-07-01", 30000, 31376],
  ["COR", "2025-12-31", 21500, 22876],
  ["COR", "2026-01-01", 26500, 27876],
  ["PAC", "2025-12-31", 29500, 30876],
  ["PAC", "2026-01-01", 30000, 31376],
  ["NAQ", "2026-02-28", 26500, 27876],
  ["NAQ", "2026-03-01", 29000, 30376],
  ["IDF", "2026-02-28", 27500, 28876],
  ["IDF", "2026-03-01", 34500, 35876],
  ["HDF", "2026-03-31", 21000, 22376],
  ["HDF", "2026-04-01", 21500, 22876],
]) {
  golden(`${region} ${date}`, ordinary(region, date, "2021-01-01"), y1, total);
}

const cpi = {
  ...ordinary("HDF", "2026-03-31", "2021-01-01"),
  event: event("2026-03-31", "identical-after-cpi"),
  cpiApplicationRegion: declared("HDF"),
  // Le définitif du 1er avril reprend le CPI. Sa date ne remplace pas le 31 mars,
  // et le dossier ne donne pas de date d’envoi distincte.
};
golden("CPI dans la région de domicile", cpi, 21000, 22376);
golden("CPI dans une autre région", { ...cpi, homeRegion: declared("NOR") }, 21000, 22376);

for (const [region, energy, cv, first, date, y1, total] of [
  ["HDF", "EL", 5, "2021-01-01", "2026-03-31", 0, 1376],
  ["HDF", "EL", 5, "2021-01-01", "2026-04-01", 10800, 12176],
  ["HDF", "EL", 4, "2015-01-01", "2026-04-01", 8600, 9976],
  ["HDF", "fuel-hybrid", 5, "2021-01-01", "2026-04-01", 21500, 22876],
  ["HDF", "fuel-hybrid", 5, "2015-01-01", "2026-04-01", 10800, 12176],
  ["NOR", "EL", 5, "2021-01-01", asOf, 30000, 31376],
  ["NOR", "EL", 5, "2015-01-01", asOf, 15000, 16376],
  ["OCC", "essence", 3, "2016-12-02", "2026-12-01", 17900, 19276],
  ["OCC", "essence", 3, "2016-12-02", asOf, 8900, 10276],
]) {
  golden(`énergie/âge ${region} ${energy} ${cv} CV ${first} ${date}`, ordinary(region, date, first, energy, cv), y1, total);
}
golden("majoration francilienne 4 CV A", ordinary("IDF", asOf, "2021-12-02", "essence", 4), 27600, 28976);
golden("majoration francilienne 4 CV B", ordinary("IDF", asOf, "2015-12-01", "essence", 4), 13800, 15176);

const normandie = ordinary("NOR");
const bretagne = ordinary("BRE");
const breBase = publication.rules.find((rule) => rule.role === "base" && rule.territory === "BRE" && rule.coveredTo === asOf);
const missingBase = { ...publication, rules: publication.rules.filter((rule) => rule !== breBase) };
const overlap = { ...publication, rules: [...publication.rules, { ...breBase, version: "concurrent" }] };
const shipment = publication.rules.find((rule) => rule.role === "shipment");
const transition = { ...publication, rules: [
  ...publication.rules.filter((rule) => rule !== shipment),
  { ...shipment, effectiveTo: asOf },
  { ...shipment, version: "hypothétique", value: 300, effectiveFrom: "2026-12-03", coveredFrom: "2026-12-03" },
] };

for (const [label, facts, expected, dataset] of [
  ["région CPI inconnue", { ...cpi, homeRegion: declared("NOR"), cpiApplicationRegion: undefined }, ["region-unknown", 1100, 276]],
  ["P.6 manquante", { ...normandie, powerCv: undefined }, ["power-unknown", 1100, 276]],
  ["P.6 contradictoire", { ...normandie, powerCv: { confidence: "conflicting", observations: [certificate(4), certificate(5)] } }, ["fact-conflict", 1100, 276]],
  ["énergie inconnue", { ...ordinary("HDF"), energy: undefined }, ["energy-unknown", 1100, 276]],
  ["date de cession seule", { ...bretagne, event: undefined, saleDate: declared(asOf) }, ["event-unknown", "event-unknown", "shipment-date-unknown"]],
  ["paiement sans rattachement", { ...bretagne, event: undefined, paymentDate: declared(asOf) }, ["event-unknown", "event-unknown", "shipment-date-unknown"]],
  ["version absente", bretagne, ["coverage-gap", 1100, 276], missingBase],
  ["versions concurrentes", bretagne, ["rule-conflict", 1100, 276], overlap],
  ["Île-de-France 2027", { ...ordinary("IDF"), event: event("2027-01-01", "definitive", { timing: "planned" }) }, ["coverage-gap", 1100, 276]],
  ["anniversaire du 29 février", ordinary("HDF", "2026-02-28", "2016-02-29"), ["leap-anniversary", 1100, 276]],
  ["changement de Y5", { ...normandie, shipmentDate: declared("2026-12-03") }, [30000, 1100, "shipment-transition"], transition],
]) {
  test(`référence — ${label}`, () => {
    const result = estimateRegistration(facts, asOf, dataset);
    assert.deepEqual(Object.values(result.posts).map((post) => post.status === "calculated" ? post.cents : post.reason), expected);
    assert.equal("totalCents" in result, false);
    if (dataset === overlap) assert.equal(result.posts.Y1.rules.filter((rule) => rule.role === "base").length, 2);
  });
}
test("référence — le lieu indiqué dans l’annonce ne change pas la région compétente", () => {
  const ad = { ...normandie, listingRegion: declared("IDF") };
  assert.deepEqual(estimateRegistration(ad, asOf), estimateRegistration(normandie, asOf));
});
for (const label of ["import UE", "DROM", "utilitaire", "collection", "transformation fiscale"]) {
  test(`référence — ${label} hors périmètre`, () => {
    const result = estimateRegistration({ ...normandie, corridor: declared("excluded") }, asOf);
    assert.equal(result.scope, "excluded");
    assert.ok(Object.values(result.posts).every((post) => post.status === "out-of-scope"));
    assert.equal("totalCents" in result, false);
  });
}

test("les preuves sont ancrées dans le dossier et aucune paire de versions d'une série ne se chevauche", () => {
  const dossier = readFileSync(new URL("../../../docs/fiscal/registration-fr-sources.md", import.meta.url), "utf8");
  const versions = new Set();
  for (const rule of publication.rules) {
    assert.ok(!versions.has(rule.version), rule.version);
    versions.add(rule.version);
    assert.ok(rule.territory === "FR" || Object.hasOwn(regions, rule.territory));
    assert.ok(rule.version.startsWith(rule.series));
    assert.ok(rule.sources.length);
    for (const id of rule.sources) {
      const source = sources[id];
      assert.ok(source && dossier.includes(source.url), id);
      assert.ok(source.excerpt && dossier.includes(`« ${source.excerpt} »`), id);
      assert.ok(isCivilDate(source.consultedOn) && (source.publishedOn === null || isCivilDate(source.publishedOn)));
    }
    for (const date of [rule.effectiveFrom, rule.effectiveTo, rule.coveredFrom, rule.coveredTo]) {
      assert.ok(date === null || isCivilDate(date));
    }
    assert.ok(rule.effectiveFrom === null || rule.effectiveFrom <= rule.coveredFrom);
    assert.ok(rule.coveredTo === null || rule.coveredFrom <= rule.coveredTo);
    assert.ok(rule.effectiveTo === null || rule.coveredTo && rule.coveredTo <= rule.effectiveTo);
    if (rule.unit.startsWith("cents")) assert.ok(Number.isSafeInteger(rule.value) && rule.value >= 0);
    for (const other of publication.rules) {
      if (rule.series !== other.series || rule === other || rule.coveredFrom > other.coveredFrom) continue;
      assert.ok(rule.coveredTo && rule.coveredTo < other.coveredFrom, `${rule.version}, ${other.version}`);
    }
  }
});

test("l’audit est rejouable, suit les faits par poste et ne dépend pas de l’ordre des règles", () => {
  const result = estimateRegistration(cpi, asOf);
  const post = result.posts.Y1;
  assert.equal(post.publication, publication.id);
  assert.equal(post.contract, publication.contract);
  assert.equal(post.facts.firstRegistration.confidence, "supported");
  assert.equal(post.facts.cpiApplicationRegion.value, "HDF");
  assert.equal(post.facts.homeRegion, undefined);
  assert.equal(post.effectiveDate, "2026-03-31");
  const withShipment = estimateRegistration({ ...cpi, shipmentDate: declared("2026-04-01") }, asOf);
  assert.equal(withShipment.posts.Y5.effectiveDate, "2026-04-01");
  assert.equal(withShipment.totalCents, result.totalCents);
  assert.ok(post.rules.some((rule) => rule.sources.includes("cpi")));
  assert.deepEqual(estimateRegistration(cpi, asOf, { ...publication, rules: publication.rules.toReversed() }), result);
  const linkedPayment = { ...cpi, event: event("2026-03-31", "taxable-cpi", { basis: "linked-payment" }) };
  assert.equal(estimateRegistration(linkedPayment, asOf).totalCents, 22376);
});

test("péremption civile au-delà de douze mois, avec rejeu historique possible", () => {
  assert.equal(estimateRegistration(normandie, "2027-12-02").stale, false);
  const historical = estimateRegistration(normandie, "2027-12-03");
  assert.equal(historical.stale, true);
  assert.equal(historical.totalCents, 31376);
  const current = estimateRegistration(ordinary("NOR", "2027-12-03"), "2027-12-03");
  assert.equal(current.stale, true);
  assert.equal(current.posts.Y4.reason, "stale-source");
  assert.equal(current.posts.Y5.reason, "stale-source");
  assert.equal("totalCents" in current, false);
});

test("bornes, dates civiles, âge ambigu avec tarif énergie prioritaire et retrait d’une publication", () => {
  assert.equal(estimateRegistration(ordinary("IDF", "2026-12-31"), asOf).totalCents, 35876);
  assert.equal(estimateRegistration(ordinary("IDF", "2027-01-01"), asOf).totalCents, undefined);
  for (const date of ["2026-02-29", "2026-12-02T00:00:00Z", "0000-02-28", "2026-04-31"]) assert.equal(isCivilDate(date), false);
  assert.equal(estimateRegistration(ordinary("HDF", "2026-02-28", "2016-02-29", "EL"), asOf).totalCents, 1376);
  assert.equal(estimateRegistration(ordinary("NOR", "2025-04-30", "2021-01-01", "EL"), asOf).posts.Y1.cents, 0);
  assert.equal(estimateRegistration(ordinary("NOR", "2025-05-01", "2021-01-01", "EL"), asOf).posts.Y1.reason, "coverage-gap");
  assert.equal(estimateRegistration(normandie, asOf, { ...publication, rules: [] }).totalCents, undefined);
});

test("une puissance invalide ne liquide pas Y1 et une puissance entière élevée conserve son calcul", () => {
  for (const cv of [0, -1, 2.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1, "5"]) {
    const result = estimateRegistration({ ...normandie, powerCv: declared(cv) }, asOf);
    assert.equal(result.posts.Y1.reason, "power-unknown");
    assert.equal(result.posts.Y4.cents, 1100);
    assert.equal(result.posts.Y5.cents, 276);
    assert.equal(result.totalCents, undefined);
  }
  assert.equal(estimateRegistration({ ...normandie, powerCv: declared(1_000_000) }, asOf).totalCents, 6_000_001_376);
});

test("l’événement incomplet ou invalide ne liquide ni Y1 ni Y4", () => {
  for (const overrides of [{ basis: undefined }, { timing: undefined }, { basis: "sale" }, { timing: "unknown" }, { date: ["2026-12-02"] }]) {
    const result = estimateRegistration({
      ...normandie, event: event(asOf, "definitive", overrides), shipmentDate: declared(asOf),
    }, asOf);
    assert.equal(result.posts.Y1.reason, "event-unknown");
    assert.equal(result.posts.Y4.reason, "event-unknown");
    assert.equal(result.totalCents, undefined);
  }
});

test("Y5 exige une date de délivrance, même avec une date d’envoi et un tarif connu", () => {
  const unknownIssue = { corridor: declared("ordinary"), shipmentDate: declared("2026-12-03") };
  for (const dataset of [publication, transition]) {
    const estimate = estimateRegistration(unknownIssue, asOf, dataset);
    assert.equal(estimate.posts.Y5.reason, "event-unknown");
    assert.equal(estimate.totalCents, undefined);
  }
  const issuedAfter = estimateRegistration({ ...unknownIssue, event: event("2026-12-03") }, asOf, transition);
  assert.equal(issuedAfter.posts.Y5.cents, 300);
});

test("Y5 conserve la chronologie sans statut et exige un tarif valide en prévision et en historique", () => {
  const facts = (date, timing) => ({
    ...normandie, event: event(date, "definitive", { timing }), shipmentDate: declared(asOf),
  });
  const earlierShipment = estimateRegistration(facts("2026-12-03"), asOf);
  assert.equal(earlierShipment.posts.Y5.reason, "shipment-before-issue");

  const fresh = estimateRegistration(facts(asOf), asOf);
  assert.equal(fresh.posts.Y5.cents, 276);
  assert.equal(fresh.posts.Y1.reason, "event-unknown");
  assert.equal(fresh.posts.Y4.reason, "event-unknown");
  assert.equal(fresh.totalCents, undefined);

  const staleDate = "2027-12-03";
  assert.equal(estimateRegistration(facts(asOf), staleDate).posts.Y5.reason, "stale-source");
  assert.equal(estimateRegistration(facts(asOf, "planned"), staleDate).posts.Y5.reason, "stale-source");
  assert.equal(estimateRegistration(facts(asOf, "actual"), staleDate).posts.Y5.cents, 276);
});

test("la nouvelle preuve hybride des Hauts-de-France cite le § 200 et conserve le rejeu", () => {
  const facts = ordinary("HDF", "2025-03-01", "2021-01-01", "fuel-hybrid");
  const current = estimateRegistration(facts, asOf);
  const previous = estimateRegistration(facts, asOf, registrationFr20261202Original);
  const rule = current.posts.Y1.rules.find(({ role }) => role === "fuel-hybrid");
  assert.equal(current.totalCents, 22376);
  assert.equal(previous.totalCents, current.totalCents);
  assert.equal(rule.coveredFrom, "2025-03-01");
  assert.ok(rule.sources.some((id) => sources[id].reference.endsWith("§ 200")));
  assert.equal(rule.previousVersion, previous.posts.Y1.rules.find(({ role }) => role === "fuel-hybrid").version);
  assert.equal(publication.previousPublication, previous.posts.Y1.publication);
});

test("Y5 contrôle la chronologie et les tarifs de toutes les délivrances concurrentes", () => {
  const compare = (dates, shipping, dataset = publication) => estimateRegistration({
    ...normandie,
    event: { confidence: "conflicting", observations: dates.map((date) => event(date)) },
    shipmentDate: declared(shipping),
  }, asOf, dataset);

  for (const dates of [["2026-12-03", "2026-12-04"], [asOf, "2026-12-04"]]) {
    const result = compare(dates, asOf);
    assert.equal(result.posts.Y5.reason, "shipment-before-issue");
    assert.equal(result.totalCents, undefined);
  }
  assert.equal(compare(["2026-12-01", asOf], asOf).posts.Y5.cents, 276);
  assert.equal(compare([asOf, "2026-12-03"], "2026-12-03", transition).posts.Y5.reason, "shipment-transition");
  const compatible = compare(["2026-12-03", "2026-12-04"], "2026-12-04", transition);
  assert.equal(compatible.posts.Y1.reason, "fact-conflict");
  assert.equal(compatible.posts.Y4.reason, "fact-conflict");
  assert.equal(compatible.posts.Y5.cents, 300);
  assert.equal(compatible.totalCents, undefined);
});
