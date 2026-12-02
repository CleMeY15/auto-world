import assert from "node:assert/strict";
import test from "node:test";
import { URLSearchParams } from "node:url";
import { estimateRegistration } from "@auto-world/fiscal-rules";
import { formatCivilDate, needsPowerConfirmation, readFields, readUniqueParam, toFacts, updateFields } from "../.test-dist/src/app/carte-grise/registration-input.js";

const date = "2026-12-02";
const ordinary = {
  scope: "ordinary", title: "definitive", region: "IDF", power: "5", energy: "essence",
  first: "2021-12-02", timing: "planned", issue: date, shipping: date,
};

for (const [field, other, expected] of [
  ["power", "6", ["fact-conflict", 1100, 276]],
  ["region", "NOR", ["fact-conflict", 1100, 276]],
  ["energy", "EL", ["fact-conflict", 1100, 276]],
  ["first", "2015-12-01", ["fact-conflict", 1100, 276]],
  ["title", "taxable-cpi", ["fact-conflict", "fact-conflict", 276]],
  ["timing", "actual", ["fact-conflict", "fact-conflict", 276]],
  ["issue", "2026-02-12", ["fact-conflict", "fact-conflict", 276]],
  ["shipping", "2026-12-03", [34500, 1100, "fact-conflict"]],
  ["scope", "excluded", ["fact-conflict", "fact-conflict", "fact-conflict"]],
]) {
  test(`un doublon de ${field} suspend seulement les postes qui en dépendent`, () => {
    const params = new URLSearchParams(ordinary);
    params.append(field, ordinary[field]);
    const identical = readFields(params);
    assert.deepEqual(identical.conflicts, []);
    assert.equal(estimateRegistration(toFacts(identical.fields), date).totalCents, 35876);

    params.append(field, other);
    const conflicting = readFields(params);
    assert.equal(conflicting.fields[field], "");
    assert.deepEqual(conflicting.conflicts, [field]);
    const estimate = estimateRegistration(toFacts(conflicting.fields, conflicting.conflicts, false, conflicting.issueAlternatives), date);
    assert.deepEqual(Object.values(estimate.posts).map((post) => post.cents ?? post.reason), expected);
    assert.equal(estimate.totalCents, undefined);
  });
}

test("un barème contradictoire ne sélectionne aucun jeu", () => {
  assert.equal(readUniqueParam(new URLSearchParams("jeu=a&jeu=a"), "jeu"), "a");
  assert.equal(readUniqueParam(new URLSearchParams("jeu=a&jeu=b"), "jeu"), undefined);
});

test("le seuil d’interface demande une confirmation sans changer la puissance fiscale", () => {
  assert.equal(needsPowerConfirmation("99"), false);
  assert.equal(needsPowerConfirmation("100"), true);
  assert.equal(toFacts({ ...ordinary, power: "1000000" }).powerCv, undefined);
  assert.equal(toFacts({ ...ordinary, power: "1000000" }, [], true).powerCv.value, 1_000_000);
  assert.equal(toFacts({ ...ordinary, power: "9007199254740992" }, [], true).powerCv, undefined);
});

test("les confirmations françaises conservent le jour civil", () => {
  assert.equal(formatCivilDate("2026-12-02"), "2 décembre 2026");
  assert.equal(formatCivilDate("2026-02-12"), "12 février 2026");
  assert.equal(formatCivilDate("2026-02-29"), "");
});

test("un titre ambigu impose une nouvelle région lors du choix du CPI ou du définitif", () => {
  const params = new URLSearchParams({ ...ordinary, region: "NOR" });
  params.append("title", "taxable-cpi");
  const { fields, conflicts } = readFields(params);
  assert.equal(fields.region, "");
  for (const title of ["taxable-cpi", "definitive"]) {
    const updated = updateFields(fields, conflicts, "title", title);
    assert.equal(updated.region, "");
    assert.equal(updated.issue, "");
    const facts = toFacts({ ...updated, issue: date });
    assert.equal(estimateRegistration(facts, date).posts.Y1.reason, "region-unknown");
    const specified = toFacts(updateFields({ ...updated, issue: date }, [], "region", "HDF"));
    assert.equal(specified[title === "taxable-cpi" ? "cpiApplicationRegion" : "homeRegion"].value, "HDF");
  }
});

test("les dates de délivrance contradictoires restent observables pour la chronologie de Y5", () => {
  const params = new URLSearchParams({ ...ordinary, issue: "2026-12-03" });
  params.append("issue", "2026-12-04");
  const input = readFields(params);
  assert.equal(input.fields.issue, "");
  assert.deepEqual(input.issueAlternatives, ["2026-12-03", "2026-12-04"]);
  const facts = toFacts(input.fields, input.conflicts, false, input.issueAlternatives);
  assert.equal(facts.event.confidence, "conflicting");
  assert.deepEqual(facts.event.observations.map(({ value }) => value.date), input.issueAlternatives);
  assert.equal(estimateRegistration(facts, date).posts.Y5.reason, "shipment-date-unknown");

  params.append("issue", "invalide");
  const invalid = readFields(params);
  assert.equal(estimateRegistration(toFacts(invalid.fields, invalid.conflicts, false, invalid.issueAlternatives), date).posts.Y5.reason, "event-unknown");
});
