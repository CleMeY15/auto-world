import assert from "node:assert/strict";
import test from "node:test";
import { URLSearchParams } from "node:url";
import { estimateRegistration } from "@auto-world/fiscal-rules";
import { formatCivilDate, needsPowerConfirmation, readRegistrationLink, toFacts } from "../.test-dist/src/app/carte-grise/registration-input.js";

const date = "2026-12-02";
const ordinary = {
  scope: "ordinary", title: "definitive", region: "IDF", power: "5", energy: "essence",
  first: "2021-12-02", timing: "planned", issue: date, shipping: date,
};

for (const [field, other] of Object.entries({
  power: "6", region: "HDF", energy: "EL", first: "2015-12-01", title: "taxable-cpi",
  timing: "actual", issue: "2026-12-03", shipping: "2026-12-03", scope: "excluded",
})) {
  test(`un doublon divergent de ${field} invalide tout le lien`, () => {
    const params = new URLSearchParams(ordinary);
    params.append(field, ordinary[field]);
    const identical = readRegistrationLink(params);
    assert.deepEqual(identical.fields, ordinary);
    assert.equal(estimateRegistration(toFacts(identical.fields), date).totalCents, 35876);

    params.append(field, other);
    assert.deepEqual(readRegistrationLink(params), { status: "conflicting" });
  });
}

test("un barème ou un paramètre inconnu répété avec des valeurs divergentes invalide le lien", () => {
  for (const key of ["jeu", "inconnu"]) {
    const params = new URLSearchParams(ordinary);
    params.append(key, "a");
    params.append(key, "a");
    assert.equal(readRegistrationLink(params).status, "valid");
    params.append(key, "b");
    assert.deepEqual(readRegistrationLink(params), { status: "conflicting" });
  }
});

test("une délivrance sans statut reste disponible pour la comparaison avec l’envoi", () => {
  const params = new URLSearchParams({ ...ordinary, issue: "2026-12-03" });
  params.delete("timing");
  const input = readRegistrationLink(params);
  assert.equal(input.fields.timing, "");
  const facts = toFacts(input.fields);
  assert.equal(facts.event.value.date, "2026-12-03");
  assert.equal(facts.event.value.timing, undefined);
  const estimate = estimateRegistration(facts, date);
  assert.equal(estimate.posts.Y1.reason, "event-unknown");
  assert.equal(estimate.posts.Y4.reason, "event-unknown");
  assert.equal(estimate.posts.Y5.reason, "shipment-before-issue");
  assert.equal(estimate.totalCents, undefined);
});

test("le seuil d’interface demande une confirmation sans changer la puissance fiscale", () => {
  assert.equal(needsPowerConfirmation("99"), false);
  assert.equal(needsPowerConfirmation("100"), true);
  assert.equal(toFacts({ ...ordinary, power: "1000000" }).powerCv, undefined);
  assert.equal(toFacts({ ...ordinary, power: "1000000" }, true).powerCv.value, 1_000_000);
  assert.equal(toFacts({ ...ordinary, power: "9007199254740992" }, true).powerCv, undefined);
});

test("les confirmations françaises conservent le jour civil", () => {
  assert.equal(formatCivilDate("2026-12-02"), "2 décembre 2026");
  assert.equal(formatCivilDate("2026-02-12"), "12 février 2026");
  assert.equal(formatCivilDate("2026-02-29"), "");
});
