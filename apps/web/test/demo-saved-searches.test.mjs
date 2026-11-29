/* global DOMException */
import assert from "node:assert/strict";
import test from "node:test";
import { parseFilterInputV2, parseFilterInputV3 } from "../.test-dist/src/demo/model.js";
import {
  captureSavedSearchCriteria,
  createSavedSearchStore,
  DEMO_SAVED_SEARCHES_KEY,
  getSavedSearchKey,
  matchingSavedSearchCatalog,
  PROTOTYPE_SAVED_SEARCHES_KEY,
  SAVED_SEARCH_LIMIT,
  savedSearchToFilterInput,
} from "../.test-dist/src/demo/saved-searches.js";

const release = { catalogId: "taxcat_saved", releaseId: "taxrel_saved_v1", revision: 1 };
const makeId = "make_saved";
const modelId = "model_saved";
const catalog = {
  schemaVersion: 2,
  dataMode: "synthetic",
  fixtureVersion: "saved-v1",
  taxonomyRelease: {
    schemaVersion: 1,
    ...release,
    releasedAt: "2026-10-15T08:00:00.000Z",
    dataMode: "synthetic",
    attributions: [{ attributionId: "taxattr_saved", kind: "synthetic_fixture", fixtureRef: "saved/searches" }],
    makes: [{ makeId, primaryName: { value: "Marque enregistrée", attributionId: "taxattr_saved" }, aliases: [] }],
    models: [{ modelId, makeId, primaryName: { value: "Modèle enregistré", attributionId: "taxattr_saved" }, aliases: [] }],
  },
};
const response = {
  schemaVersion: 2,
  dataMode: "synthetic",
  fixtureVersion: "saved-v1",
  taxonomyRelease: release,
  dataAsOf: "2026-10-15T08:00:00.000Z",
  state: "complete",
  results: [],
  totalCount: 0,
};
const numericCriteria = { query: { schemaVersion: 2, sort: "listing_asc", priceMaxMinor: 12345, mileageMaxKm: 123.5 } };
const identityCriteria = { query: { schemaVersion: 2, sort: "price_asc", makeId, modelId, firstRegistrationYear: 2022 }, binding: { fixtureVersion: "saved-v1", taxonomyRelease: release } };
const richCriteria = {
  query: {
    schemaVersion: 3,
    sort: "mileage_desc",
    text: "etoile modele",
    priceMaxMinor: 9876543,
    mileageMaxKm: 456.75,
    makeId,
    modelId,
    firstRegistrationYear: 2022,
  },
  binding: { fixtureVersion: "saved-v1", taxonomyRelease: release },
};

function memory(initial = null) {
  let value = initial;
  return {
    get value() { return value; },
    set value(next) { value = next; },
    getItem(key) { assert.equal(key, DEMO_SAVED_SEARCHES_KEY); return value; },
    setItem(key, next) { assert.equal(key, DEMO_SAVED_SEARCHES_KEY); value = next; },
    removeItem(key) { assert.equal(key, DEMO_SAVED_SEARCHES_KEY); value = null; },
  };
}

test("pure helpers capture cursorless criteria and require the exact catalogue for identity", () => {
  const cursor = `cur_${"a".repeat(64)}`;
  const captured = captureSavedSearchCriteria({ ...identityCriteria.query, cursor }, response, response.dataAsOf);
  assert.ok(captured);
  assert.equal("cursor" in captured.query, false);
  assert.deepEqual(captured.binding, { fixtureVersion: "saved-v1", taxonomyRelease: release });
  assert.equal(Object.isFrozen(captured), true);
  assert.equal(Object.isFrozen(captured.query), true);
  assert.ok(matchingSavedSearchCatalog(captured, catalog));
  assert.equal(matchingSavedSearchCatalog(captured, { ...catalog, fixtureVersion: "other" }), undefined);
  assert.equal(matchingSavedSearchCatalog(captured, { ...catalog, taxonomyRelease: { ...catalog.taxonomyRelease, models: [] } }), undefined);
  assert.equal(savedSearchToFilterInput(captured), undefined);
  assert.deepEqual(savedSearchToFilterInput(captured, undefined, true), {
    priceMaxEUR: "", mileageMaxKm: "", sort: "price_asc", text: "", makeId: "", modelId: "", firstRegistrationYear: "2022",
  });
});

test("capture validates projection freshness at receipt time, not its observation time", () => {
  const fresh = { ...response, dataAsOf: new Date().toISOString() };
  assert.deepEqual(captureSavedSearchCriteria(numericCriteria.query, fresh), numericCriteria);
  const stale = { ...response, state: "stale", reason: "projection_stale" };
  delete stale.totalCount;
  const receivedAt = "2026-10-15T08:01:00.001Z";
  assert.deepEqual(captureSavedSearchCriteria(numericCriteria.query, stale, receivedAt), numericCriteria);
  assert.equal(captureSavedSearchCriteria(numericCriteria.query, stale, response.dataAsOf), undefined);
  assert.equal(captureSavedSearchCriteria(numericCriteria.query, response, receivedAt), undefined);
  assert.ok(captureSavedSearchCriteria(numericCriteria.query, response, response.dataAsOf));
});

test("form restoration round-trips exact safe cents and exponent-form mileage", () => {
  for (const criteria of [
    { query: { schemaVersion: 2, sort: "price_desc", priceMaxMinor: 0, mileageMaxKm: 0 } },
    { query: { schemaVersion: 2, sort: "mileage_asc", priceMaxMinor: Number.MAX_SAFE_INTEGER, mileageMaxKm: 1e-7 } },
    { query: { schemaVersion: 2, sort: "mileage_desc", mileageMaxKm: Number.MIN_VALUE } },
  ]) {
    const input = savedSearchToFilterInput(criteria);
    assert.ok(input);
    const parsed = parseFilterInputV2(input);
    assert.equal(parsed.ok, true);
    assert.deepEqual(parsed.query, criteria.query);
  }
  for (const sort of ["listing_asc", "price_asc", "price_desc", "mileage_asc", "mileage_desc"]) {
    const input = savedSearchToFilterInput({ query: { schemaVersion: 2, sort } });
    assert.equal(parseFilterInputV2(input).query.sort, sort);
  }
  assert.equal(
    getSavedSearchKey({ query: { schemaVersion: 2, sort: "listing_asc", mileageMaxKm: -0 } }),
    getSavedSearchKey({ query: { schemaVersion: 2, sort: "listing_asc", mileageMaxKm: 0 } }),
  );
});

test("store hydrates without server reads, normalizes names, persists canonical identity and undo order", () => {
  let providerCalls = 0;
  const storage = memory();
  const store = createSavedSearchStore({ storageProvider: () => { providerCalls += 1; return storage; } });
  assert.equal(store.getServerSnapshot().storageStatus, "unhydrated");
  assert.equal(providerCalls, 0);
  assert.equal(store.add("too early", numericCriteria).reason, "readonly");
  store.hydrate();
  assert.equal(providerCalls, 1);
  const hydratedSnapshot = store.getSnapshot();
  assert.strictEqual(store.getSnapshot(), hydratedSnapshot);
  assert.deepEqual(store.add("  E\u0301lectrique  ", numericCriteria), { ok: true });
  assert.deepEqual(store.add("Même filtre", numericCriteria), { ok: false, reason: "duplicate" });
  assert.equal(store.getSnapshot().searches[0].name, "Électrique");
  const firstKey = getSavedSearchKey(numericCriteria);
  assert.equal(store.remove(firstKey), true);
  assert.equal(store.getSnapshot().canUndo, true);
  assert.deepEqual(store.undo(), { name: "Électrique", criteria: numericCriteria });
  assert.deepEqual(JSON.parse(storage.value), { schemaVersion: 2, searches: [{ name: "Électrique", criteria: numericCriteria }] });
  assert.equal(Object.isFrozen(store.getSnapshot()), true);
  assert.equal(Object.isFrozen(store.getSnapshot().searches), true);
  assert.equal(Object.isFrozen(store.getSnapshot().searches[0].criteria.query), true);
});

test("rename changes only the selected name at its original position, including in a full collection", () => {
  const storage = memory();
  const store = createSavedSearchStore({ storageProvider: () => storage });
  const server = store.getServerSnapshot();
  assert.deepEqual(store.rename(getSavedSearchKey(richCriteria), "Trop tôt", server), { ok: false, reason: "readonly" });
  store.hydrate();
  assert.deepEqual(store.add("Complète", richCriteria), { ok: true });
  for (let index = 1; index < SAVED_SEARCH_LIMIT; index += 1) {
    assert.deepEqual(store.add(`Recherche ${index}`, { query: { schemaVersion: 2, sort: "listing_asc", mileageMaxKm: index } }), { ok: true });
  }
  const before = store.getSnapshot();
  const preservedCriteria = globalThis.structuredClone(before.searches[0].criteria);
  const key = getSavedSearchKey(before.searches[0].criteria);

  assert.deepEqual(store.rename(key, "  E\u0301lectriques  ", before), { ok: true, outcome: "renamed" });

  const after = store.getSnapshot();
  assert.notStrictEqual(after, before);
  assert.deepEqual(before.searches[0], { name: "Complète", criteria: richCriteria });
  assert.equal(after.searches[0].name, "Électriques");
  assert.deepEqual(after.searches[0].criteria, preservedCriteria);
  assert.equal(getSavedSearchKey(after.searches[0].criteria), key);
  assert.deepEqual(after.searches.slice(1), before.searches.slice(1));
  assert.equal(after.searches.length, SAVED_SEARCH_LIMIT);
  assert.equal(Object.isFrozen(after), true);
  assert.equal(Object.isFrozen(after.searches[0]), true);
  assert.equal(Object.isFrozen(after.searches[0].criteria.query), true);
  assert.deepEqual(JSON.parse(storage.value).searches[0], { name: "Électriques", criteria: richCriteria });
});

test("rename accepts duplicate Unicode labels and returns an immutable zero-write normalized no-op", () => {
  const storage = memory();
  let writes = 0;
  const setItem = storage.setItem;
  storage.setItem = (key, value) => { writes += 1; setItem.call(storage, key, value); };
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("Électriques", numericCriteria);
  store.add("Famille", identityCriteria);
  const expected = store.getSnapshot();
  const writesBefore = writes;
  const firstKey = getSavedSearchKey(numericCriteria);
  const secondKey = getSavedSearchKey(identityCriteria);

  assert.deepEqual(store.rename(firstKey, "  E\u0301lectriques  ", expected), { ok: true, outcome: "unchanged" });
  assert.strictEqual(store.getSnapshot(), expected);
  assert.equal(writes, writesBefore);
  assert.deepEqual(store.rename(secondKey, "Électriques", expected), { ok: true, outcome: "renamed" });
  assert.deepEqual(store.getSnapshot().searches.map(({ name }) => name), ["Électriques", "Électriques"]);
});

test("rename rejects hostile keys and names, missing targets and stale snapshots without coercion or writes", () => {
  const storage = memory();
  let writes = 0;
  const setItem = storage.setItem;
  storage.setItem = (key, value) => { writes += 1; setItem.call(storage, key, value); };
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("Initiale", richCriteria);
  const expected = store.getSnapshot();
  const key = getSavedSearchKey(richCriteria);
  const writesBefore = writes;
  let coercions = 0;
  const hostile = { toString() { coercions += 1; throw new Error("must not coerce"); } };

  for (const [candidateKey, name] of [
    [key, ""],
    [key, "\u0000"],
    [key, "\u202etest"],
    [key, "\ud800"],
    [key, "x".repeat(61)],
    [hostile, "Objet"],
    [key, hostile],
  ]) assert.deepEqual(store.rename(candidateKey, name, expected), { ok: false, reason: "invalid" });
  assert.deepEqual(store.rename(getSavedSearchKey(numericCriteria), "Absente", expected), { ok: false, reason: "stale" });
  store.add("Deuxième", numericCriteria);
  assert.deepEqual(store.rename(key, "Obsolète", expected), { ok: false, reason: "stale" });
  assert.equal(coercions, 0);
  assert.equal(writes, writesBefore + 1);
  assert.equal(store.getSnapshot().searches[0].name, "Initiale");
});

test("rename preserves an unrelated local removal undo and its original insertion index", () => {
  const storage = memory();
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("A", numericCriteria);
  store.add("B", identityCriteria);
  store.add("C", richCriteria);
  assert.equal(store.remove(getSavedSearchKey(numericCriteria)), true);
  const expected = store.getSnapshot();
  assert.equal(expected.canUndo, true);

  assert.deepEqual(store.rename(getSavedSearchKey(identityCriteria), "B renommée", expected), { ok: true, outcome: "renamed" });
  assert.equal(store.getSnapshot().canUndo, true);
  assert.deepEqual(store.undo(), { name: "A", criteria: numericCriteria });
  assert.deepEqual(store.getSnapshot().searches.map(({ name }) => name), ["A", "B renommée", "C"]);
});

test("store rejects hostile direct values, invalid names, cursor, missing bindings and capacity overflow", () => {
  const storage = memory();
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  let getterCalls = 0;
  const query = {};
  Object.defineProperty(query, "schemaVersion", { enumerable: true, get() { getterCalls += 1; return 2; } });
  Object.defineProperty(query, "sort", { enumerable: true, value: "listing_asc" });
  assert.deepEqual(store.add("Getter", { query }), { ok: false, reason: "invalid" });
  assert.equal(getterCalls, 0);
  for (const prototypeValue of [null, 0]) {
    const prototypeQuery = { schemaVersion: 2, sort: "listing_asc" };
    Object.defineProperty(prototypeQuery, "__proto__", { enumerable: true, value: prototypeValue });
    assert.deepEqual(store.add("Prototype", { query: prototypeQuery }), { ok: false, reason: "invalid" });
  }
  const hostile = new Proxy({}, { ownKeys() { throw new Error("hostile proxy"); } });
  assert.doesNotThrow(() => store.add("Proxy", hostile));
  assert.deepEqual(store.add("Proxy", hostile), { ok: false, reason: "invalid" });
  for (const bad of ["", "\u0000", "\u202etest", "\ud800", "x".repeat(61)]) assert.equal(store.add(bad, numericCriteria).reason, "invalid");
  assert.equal(store.add("Cursor", { query: { ...numericCriteria.query, cursor: `cur_${"b".repeat(64)}` } }).reason, "invalid");
  assert.equal(store.add("Sans provenance", { query: identityCriteria.query }).reason, "invalid");
  assert.equal(store.add("Provenance inutile", { query: numericCriteria.query, binding: identityCriteria.binding }).reason, "invalid");
  assert.equal(store.add("Provenance absente", { query: numericCriteria.query, binding: undefined }).reason, "invalid");
  assert.equal(store.add("Provenance ligne", { query: identityCriteria.query, binding: { ...identityCriteria.binding, fixtureVersion: "saved-v1\n" } }).reason, "invalid");
  for (let index = 0; index < SAVED_SEARCH_LIMIT; index += 1) assert.deepEqual(store.add(`Recherche ${index}`, { query: { schemaVersion: 2, sort: "listing_asc", mileageMaxKm: index } }), { ok: true });
  assert.deepEqual(store.add("Pleine", { query: { schemaVersion: 2, sort: "listing_asc", mileageMaxKm: 99 } }), { ok: false, reason: "full" });
});

test("decode rejects extra, duplicate, prototype, duplicate criteria, noncanonical names, oversize and future bytes", () => {
  const invalidValues = [
    '{"schemaVersion":1,"searches":[],"tracking":"x"}',
    '{"schemaVersion":1,"schemaVersion":1,"searches":[]}',
    '{"schemaVersion":1,"searches":[],"__proto__":{}}',
    JSON.stringify({ schemaVersion: 1, searches: [{ name: " spaced ", criteria: numericCriteria }] }),
    JSON.stringify({ schemaVersion: 1, searches: [{ name: "A", criteria: numericCriteria }, { name: "B", criteria: numericCriteria }] }),
    `{"schemaVersion":1,"searches":[],"padding":"${"x".repeat(17_000)}"}`,
  ];
  for (const value of invalidValues) {
    const store = createSavedSearchStore({ storageProvider: () => memory(value) });
    assert.equal(store.hydrate().storageStatus, "corrupt");
    assert.equal(store.add("Blocked", numericCriteria).reason, "readonly");
  }
  const futureBytes = '{"schemaVersion":3,"searches":[],"policy":"future"}';
  const futureStorage = memory(futureBytes);
  const future = createSavedSearchStore({ storageProvider: () => futureStorage });
  assert.equal(future.hydrate().storageStatus, "future");
  assert.deepEqual(future.reset(), { ok: false });
  assert.equal(futureStorage.value, futureBytes);
});

test("persisted mutations reread latest state and actual events ignore stale payloads and wrong storage", () => {
  const storage = memory();
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("Local", numericCriteria);
  const externalCriteria = { query: { schemaVersion: 2, sort: "price_desc", mileageMaxKm: 7 } };
  storage.value = JSON.stringify({ schemaVersion: 1, searches: [{ name: "Externe", criteria: externalCriteria }] });
  assert.deepEqual(store.add("Après", identityCriteria), { ok: true });
  assert.deepEqual(store.getSnapshot().searches.map((item) => item.name), ["Externe", "Après"]);
  storage.value = null;
  store.reconcileStorageEvent({ key: DEMO_SAVED_SEARCHES_KEY, newValue: "stale", storageArea: storage });
  assert.deepEqual(store.getSnapshot().searches, []);
  store.add("Encore", numericCriteria);
  const other = memory();
  storage.value = null;
  store.reconcileStorageEvent({ key: null, newValue: null, storageArea: other });
  assert.equal(store.getSnapshot().searches.length, 1);
  store.reconcileStorageEvent({ key: null, newValue: null, storageArea: storage });
  assert.equal(store.getSnapshot().searches.length, 0);
});

test("rename rejects every externally changed snapshot without overwriting or resurrecting data", () => {
  const externalCases = [
    ["renamed target", [{ name: "Externe", criteria: numericCriteria }, { name: "B", criteria: identityCriteria }]],
    ["removed target", [{ name: "B", criteria: identityCriteria }]],
    ["reordered collection", [{ name: "B", criteria: identityCriteria }, { name: "A", criteria: numericCriteria }]],
    ["unrelated changed bytes", [{ name: "A", criteria: numericCriteria }, { name: "B externe", criteria: identityCriteria }]],
  ];
  for (const [label, searches] of externalCases) {
    const storage = memory();
    const store = createSavedSearchStore({ storageProvider: () => storage });
    store.hydrate();
    store.add("A", numericCriteria);
    store.add("B", identityCriteria);
    const expected = store.getSnapshot();
    const externalBytes = JSON.stringify({ schemaVersion: 2, searches });
    storage.value = externalBytes;

    assert.deepEqual(store.rename(getSavedSearchKey(numericCriteria), `Locale ${label}`, expected), { ok: false, reason: "stale" }, label);
    assert.equal(storage.value, externalBytes, label);
    assert.deepEqual(store.getSnapshot().searches, searches, label);
  }

  const resetStorage = memory();
  const resetStore = createSavedSearchStore({ storageProvider: () => resetStorage });
  resetStore.hydrate();
  resetStore.add("A", numericCriteria);
  const resetExpected = resetStore.getSnapshot();
  resetStorage.value = null;
  assert.deepEqual(resetStore.rename(getSavedSearchKey(numericCriteria), "Locale", resetExpected), { ok: false, reason: "stale" });
  assert.equal(resetStorage.value, null);
  assert.deepEqual(resetStore.getSnapshot().searches, []);
});

test("rename preserves corrupt and future replacements as readonly", () => {
  for (const [expectedStatus, protectedBytes] of [
    ["corrupt", '{"schemaVersion":2,"searches":[{"name":"bad"}]}'],
    ["future", '{"schemaVersion":3,"searches":[],"policy":"external"}'],
  ]) {
    const storage = memory();
    const store = createSavedSearchStore({ storageProvider: () => storage });
    store.hydrate();
    store.add("A", numericCriteria);
    const expected = store.getSnapshot();
    storage.value = protectedBytes;

    assert.deepEqual(store.rename(getSavedSearchKey(numericCriteria), "Locale", expected), { ok: false, reason: "readonly" });
    assert.equal(store.getSnapshot().storageStatus, expectedStatus);
    assert.equal(storage.value, protectedBytes);
  }
});

test("a persisted read failure invalidates the old snapshot before an explicit memory-only rename", () => {
  const storage = memory();
  const persistedGet = storage.getItem;
  let denyReads = false;
  storage.getItem = (key) => {
    if (denyReads) throw new DOMException("denied", "SecurityError");
    return persistedGet.call(storage, key);
  };
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("A", richCriteria);
  const persisted = store.getSnapshot();
  const persistedBytes = storage.value;
  denyReads = true;

  assert.deepEqual(store.rename(getSavedSearchKey(richCriteria), "Session", persisted), { ok: false, reason: "stale" });
  const denied = store.getSnapshot();
  assert.equal(denied.storageStatus, "denied");
  assert.deepEqual(store.rename(getSavedSearchKey(richCriteria), "Session", denied), { ok: true, outcome: "renamed" });
  assert.equal(store.getSnapshot().storageStatus, "denied");
  assert.equal(store.getSnapshot().searches[0].name, "Session");
  assert.equal(storage.value, persistedBytes);
});

test("rename remains memory-only in quota and denied modes", () => {
  const original = JSON.stringify({ schemaVersion: 2, searches: [{ name: "Originale", criteria: richCriteria }] });
  const quotaStorage = memory(original);
  quotaStorage.setItem = () => { throw new DOMException("quota", "QuotaExceededError"); };
  const quota = createSavedSearchStore({ storageProvider: () => quotaStorage });
  const quotaSnapshot = quota.hydrate();
  assert.deepEqual(quota.rename(getSavedSearchKey(richCriteria), "Quota", quotaSnapshot), { ok: true, outcome: "renamed" });
  assert.equal(quota.getSnapshot().storageStatus, "quota");
  assert.equal(quota.getSnapshot().searches[0].name, "Quota");
  assert.equal(quotaStorage.value, original);

  const denied = createSavedSearchStore({ storageProvider() { throw new DOMException("denied", "SecurityError"); } });
  denied.hydrate();
  denied.add("Session", richCriteria);
  const deniedSnapshot = denied.getSnapshot();
  assert.deepEqual(denied.rename(getSavedSearchKey(richCriteria), "Mémoire", deniedSnapshot), { ok: true, outcome: "renamed" });
  assert.equal(denied.getSnapshot().storageStatus, "denied");
  assert.equal(denied.getSnapshot().searches[0].name, "Mémoire");
});

test("offline and prototype saved-search renames remain isolated by storage key", () => {
  const values = new Map([
    [DEMO_SAVED_SEARCHES_KEY, JSON.stringify({ schemaVersion: 2, searches: [{ name: "Hors ligne", criteria: numericCriteria }] })],
    [PROTOTYPE_SAVED_SEARCHES_KEY, JSON.stringify({ schemaVersion: 2, searches: [{ name: "Prototype", criteria: richCriteria }] })],
    ["auto-world.demo.saved-comparisons.v1", "comparison sentinel"],
    ["auto-world.demo.favorites.v1", "favorite sentinel"],
  ]);
  const writes = [];
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { writes.push(key); values.set(key, value); },
    removeItem(key) { writes.push(key); values.delete(key); },
  };
  const offline = createSavedSearchStore({ storageProvider: () => storage, namespace: "offline" });
  const prototype = createSavedSearchStore({ storageProvider: () => storage, namespace: "prototype" });
  const offlineSnapshot = offline.hydrate();
  const prototypeSnapshot = prototype.hydrate();

  assert.deepEqual(offline.rename(getSavedSearchKey(numericCriteria), "Locale", offlineSnapshot), { ok: true, outcome: "renamed" });
  assert.deepEqual(prototype.rename(getSavedSearchKey(richCriteria), "Démo", prototypeSnapshot), { ok: true, outcome: "renamed" });
  assert.deepEqual(writes, [DEMO_SAVED_SEARCHES_KEY, PROTOTYPE_SAVED_SEARCHES_KEY]);
  assert.equal(JSON.parse(values.get(DEMO_SAVED_SEARCHES_KEY)).searches[0].name, "Locale");
  assert.equal(JSON.parse(values.get(PROTOTYPE_SAVED_SEARCHES_KEY)).searches[0].name, "Démo");
  assert.equal(values.get("auto-world.demo.saved-comparisons.v1"), "comparison sentinel");
  assert.equal(values.get("auto-world.demo.favorites.v1"), "favorite sentinel");
});

test("noncanonical valid JSON is accepted and canonicalized by the next explicit mutation", () => {
  const storage = memory(`{ "searches" : [ { "criteria" : { "query" : { "sort" : "listing_asc", "schemaVersion" : 2 } }, "name" : "Valide" } ], "schemaVersion" : 1 }`);
  const store = createSavedSearchStore({ storageProvider: () => storage });
  assert.equal(store.hydrate().storageStatus, "persisted");
  assert.deepEqual(store.add("Deux", numericCriteria), { ok: true });
  assert.equal(storage.value, JSON.stringify({ schemaVersion: 2, searches: [
    { name: "Valide", criteria: { query: { schemaVersion: 2, sort: "listing_asc" } } },
    { name: "Deux", criteria: numericCriteria },
  ] }));
});

test("V3 words persist canonically, restore without submitting and deduplicate semantic equivalents", () => {
  const words = { query: { schemaVersion: 3, sort: "listing_asc", text: "etoile modele" } };
  const captured = captureSavedSearchCriteria({ schemaVersion: 3, sort: "listing_asc", text: "Modèle Étoile" }, response, response.dataAsOf);
  assert.deepEqual(captured, words);
  const input = savedSearchToFilterInput(words);
  assert.equal(input.text, "etoile modele");
  assert.deepEqual(parseFilterInputV3(input), { ok: true, query: words.query });

  const storage = memory(JSON.stringify({ schemaVersion: 1, searches: [{ name: "Ancienne", criteria: numericCriteria }] }));
  const store = createSavedSearchStore({ storageProvider: () => storage });
  assert.equal(store.hydrate().storageStatus, "persisted");
  assert.match(storage.value, /"schemaVersion":1/u);
  assert.deepEqual(store.add("Avec mots", words), { ok: true });
  const persisted = JSON.parse(storage.value);
  assert.equal(persisted.schemaVersion, 2);
  assert.deepEqual(persisted.searches.map((item) => item.criteria.query.schemaVersion), [2, 3]);
  assert.deepEqual(store.add("Même mots", { query: { schemaVersion: 3, sort: "listing_asc", text: "MODELE etoile" } }), { ok: false, reason: "duplicate" });
  assert.equal(getSavedSearchKey({ query: { schemaVersion: 3, sort: "listing_asc" } }), getSavedSearchKey({ query: { schemaVersion: 2, sort: "listing_asc" } }));
  const wordIdentity = { query: { ...identityCriteria.query, schemaVersion: 3, text: "etoile modele" }, binding: identityCriteria.binding };
  assert.equal(savedSearchToFilterInput(wordIdentity), undefined);
  assert.deepEqual(savedSearchToFilterInput(wordIdentity, undefined, true), {
    priceMaxEUR: "", mileageMaxKm: "", sort: "price_asc", text: "etoile modele", makeId: "", modelId: "", firstRegistrationYear: "2022",
  });
});

test("quota and denied sessions retain local edits and preserve original bytes", () => {
  const original = JSON.stringify({ schemaVersion: 1, searches: [] });
  const storage = memory(original);
  storage.setItem = () => { throw new DOMException("quota", "QuotaExceededError"); };
  const quota = createSavedSearchStore({ storageProvider: () => storage });
  quota.hydrate();
  assert.deepEqual(quota.add("Un", numericCriteria), { ok: true });
  assert.equal(quota.getSnapshot().storageStatus, "quota");
  assert.deepEqual(quota.add("Deux", identityCriteria), { ok: true });
  assert.deepEqual(quota.getSnapshot().searches.map((item) => item.name), ["Un", "Deux"]);
  assert.equal(storage.value, original);
  quota.reconcileStorageEvent({ key: DEMO_SAVED_SEARCHES_KEY, newValue: original, storageArea: storage });
  assert.equal(quota.getSnapshot().searches.length, 2);
  assert.deepEqual(quota.reset(), { ok: true, scope: "session" });
  assert.equal(storage.value, original);

  const denied = createSavedSearchStore({ storageProvider() { throw new DOMException("denied", "SecurityError"); } });
  assert.equal(denied.hydrate().storageStatus, "denied");
  assert.deepEqual(denied.add("Session", numericCriteria), { ok: true });
  assert.equal(denied.getSnapshot().storageStatus, "denied");
});

test("corrupt reset is guarded by exact observed bytes and future replacement is never erased", () => {
  const corruptBytes = '{"schemaVersion":1,"searches":[{"name":"bad"}]}';
  const storage = memory(corruptBytes);
  const store = createSavedSearchStore({ storageProvider: () => storage });
  assert.equal(store.hydrate().storageStatus, "corrupt");
  storage.value = JSON.stringify({ schemaVersion: 1, searches: [{ name: "Recovered", criteria: numericCriteria }] });
  assert.deepEqual(store.reset(), { ok: false });
  assert.equal(store.getSnapshot().storageStatus, "persisted");
  assert.equal(storage.value, JSON.stringify({ schemaVersion: 1, searches: [{ name: "Recovered", criteria: numericCriteria }] }));
  storage.value = '{"schemaVersion":3,"searches":[]}';
  assert.deepEqual(store.reset(), { ok: false });
  assert.equal(store.getSnapshot().storageStatus, "future");
  assert.equal(storage.value, '{"schemaVersion":3,"searches":[]}');

  const resetStorage = memory(corruptBytes);
  const resettable = createSavedSearchStore({ storageProvider: () => resetStorage });
  resettable.hydrate();
  assert.deepEqual(resettable.reset(), { ok: true, scope: "persisted" });
  assert.equal(resetStorage.value, null);
});

test("latest corrupt data blocks a mutation and a failed reset retains memory and bytes", () => {
  const storage = memory();
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("Sûre", numericCriteria);
  const corrupt = '{"schemaVersion":1,"searches":[{"name":"incomplète"}]}';
  storage.value = corrupt;
  assert.deepEqual(store.add("Bloquée", identityCriteria), { ok: false, reason: "readonly" });
  assert.equal(store.getSnapshot().storageStatus, "corrupt");
  assert.deepEqual(store.getSnapshot().searches.map((item) => item.name), ["Sûre"]);
  storage.removeItem = () => { throw new DOMException("denied", "SecurityError"); };
  assert.deepEqual(store.reset(), { ok: false });
  assert.equal(storage.value, corrupt);
  assert.deepEqual(store.getSnapshot().searches.map((item) => item.name), ["Sûre"]);
});

test("external replacement clears undo and prevents resurrection", () => {
  const storage = memory();
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("À supprimer", numericCriteria);
  store.remove(getSavedSearchKey(numericCriteria));
  assert.equal(store.getSnapshot().canUndo, true);
  storage.value = JSON.stringify({ schemaVersion: 1, searches: [{ name: "Autre", criteria: identityCriteria }] });
  store.reconcileStorageEvent({ key: DEMO_SAVED_SEARCHES_KEY, newValue: storage.value, storageArea: storage });
  assert.equal(store.getSnapshot().canUndo, false);
  assert.equal(store.undo(), undefined);
});

test("undo is no longer offered when its criterion is re-added or the store becomes full", () => {
  const storage = memory();
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("Originale", numericCriteria);
  store.remove(getSavedSearchKey(numericCriteria));
  assert.equal(store.getSnapshot().canUndo, true);
  assert.deepEqual(store.add("Réajoutée", numericCriteria), { ok: true });
  assert.equal(store.getSnapshot().canUndo, false);

  store.remove(getSavedSearchKey(numericCriteria));
  for (let index = 0; index < SAVED_SEARCH_LIMIT; index += 1) {
    assert.deepEqual(store.add(`Remplissage ${index}`, { query: { schemaVersion: 2, sort: "listing_asc", mileageMaxKm: index } }), { ok: true });
  }
  assert.equal(store.getSnapshot().searches.length, SAVED_SEARCH_LIMIT);
  assert.equal(store.getSnapshot().canUndo, false);
  assert.equal(store.undo(), undefined);
});

test("undo rechecks removal after its persisted reread observes an external replacement", () => {
  const storage = memory();
  const store = createSavedSearchStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("À supprimer", numericCriteria);
  store.remove(getSavedSearchKey(numericCriteria));
  storage.value = JSON.stringify({ schemaVersion: 1, searches: [{ name: "Autre", criteria: identityCriteria }] });
  assert.equal(store.undo(), undefined);
  assert.deepEqual(store.getSnapshot().searches.map((item) => item.name), ["Autre"]);
  assert.equal(store.getSnapshot().canUndo, false);
});
