import assert from "node:assert/strict";
import test from "node:test";
import { catalogMatchesResponse, modelsForMake, resolveDescription } from "../.test-dist/src/demo/catalog.js";
import { descriptionHistory, descriptionDifferences } from "../.test-dist/src/demo/description-history.js";

const releaseRef = { catalogId: "taxcat_fixture", releaseId: "taxrel_fixture", revision: 1 };
const catalog = {
  schemaVersion: 2,
  dataMode: "synthetic",
  fixtureVersion: "fixture-v2",
  taxonomyRelease: {
    schemaVersion: 1,
    ...releaseRef,
    releasedAt: "2026-10-14T08:00:00.000Z",
    dataMode: "synthetic",
    attributions: [{ attributionId: "taxattr_fixture", kind: "synthetic_fixture", fixtureRef: "ui-description" }],
    makes: [{ makeId: "make_fixture", primaryName: { value: "Marque UI fictive", attributionId: "taxattr_fixture" }, aliases: [] }],
    models: [{ modelId: "model_fixture", makeId: "make_fixture", primaryName: { value: "Modèle UI fictif", attributionId: "taxattr_fixture" }, aliases: [] }],
  },
};
const response = { fixtureVersion: "fixture-v2", taxonomyRelease: releaseRef };
const value = { release: releaseRef, makeId: "make_fixture", modelId: "model_fixture", firstRegistrationYear: 2022, attribution: { kind: "synthetic_fixture", fixtureRef: "ui-description" } };

test("catalog matching binds fixture and release before label resolution", () => {
  assert.equal(catalogMatchesResponse(catalog, response), true);
  assert.equal(catalogMatchesResponse(catalog, { ...response, fixtureVersion: "other" }), false);
  assert.equal(catalogMatchesResponse(catalog, { ...response, taxonomyRelease: { ...releaseRef, revision: 2 } }), false);
  assert.deepEqual(resolveDescription(catalog, value), { makeLabel: "Marque UI fictive", modelLabel: "Modèle UI fictif", firstRegistrationYear: 2022 });
  assert.equal(resolveDescription(undefined, value), undefined);
  assert.equal(resolveDescription(catalog, { ...value, attribution: { kind: "synthetic_fixture", fixtureRef: "unadmitted" } }), undefined);
});

test("model choices stay scoped to their parent make", () => {
  assert.deepEqual(modelsForMake(catalog, "make_fixture").map((model) => model.modelId), ["model_fixture"]);
  assert.deepEqual(modelsForMake(catalog, "make_unknown"), []);
});

const capturedAt = "2026-11-08T12:00:00.000Z";
const original = { evidenceId: `de_${"1".repeat(64)}`, capturedAt, value: { ...value, firstRegistrationYear: 2016 } };
const updated = { evidenceId: `de_${"2".repeat(64)}`, capturedAt, value: { ...value, firstRegistrationYear: 2024 } };
const repeated = { ...updated, evidenceId: `de_${"3".repeat(64)}`, capturedAt: "2026-11-08T12:01:00.000Z" };
const result = {
  description: { status: "authored_synthetic", evidenceId: updated.evidenceId, value: updated.value },
  descriptionEvidence: [original, updated, repeated],
};

test("comparison uses the declared evidence ID across tied dates and a later repeat", () => {
  const { current, retained } = descriptionHistory(result, catalog);
  assert.equal(current.evidence, updated);
  assert.deepEqual(retained.map(({ evidence }) => evidence), [repeated, original]);
  assert.deepEqual(descriptionDifferences(retained[0], current), []);
  assert.deepEqual(descriptionDifferences(retained[1], current), [
    { field: "Année de première immatriculation", chosen: 2016, current: 2024 },
  ]);
});

test("omitting the current description leaves both authored years available", () => {
  const { current, retained } = descriptionHistory({
    description: { status: "unavailable" },
    descriptionEvidence: [original, updated],
  }, catalog);
  assert.equal(current, undefined);
  assert.deepEqual(retained.map(({ labels }) => labels.firstRegistrationYear), [2024, 2016]);
});

test("both sides of a comparison require release, attribution and model resolution", () => {
  const { current } = descriptionHistory(result, catalog);
  for (const [source, changes] of [
    [undefined, {}],
    [catalog, { release: { ...releaseRef, revision: 2 } }],
    [catalog, { attribution: { ...value.attribution, fixtureRef: "unknown" } }],
    [catalog, { modelId: "model_unknown" }],
  ]) {
    const { retained } = descriptionHistory({ ...result, descriptionEvidence: [
      { ...original, value: { ...original.value, ...changes } }, updated,
    ] }, source);
    assert.equal(retained[0].labels, undefined);
    assert.equal(descriptionDifferences(retained[0], current), undefined);
    assert.equal(descriptionDifferences(current, retained[0]), undefined);
  }
});
