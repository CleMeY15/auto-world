import assert from "node:assert/strict";
import test from "node:test";
import { createSavedComparisonStore } from "../.test-dist/src/demo/saved-comparisons.js";
import { createSavedSearchStore } from "../.test-dist/src/demo/saved-searches.js";

for (const [collection, version, create] of [
  ["searches", 2, createSavedSearchStore],
  ["comparisons", 1, createSavedComparisonStore],
]) {
  const items = `"${collection}":[]`;
  const supported = `"schemaVersion":${version}`;
  const future = `"schemaVersion":${version + 1}`;
  const escapedFuture = String.raw`"schema\u0056ersion":${version + 1}e0`;
  const valid = `{${supported},${items}}`;
  const padded = (size) => valid.padEnd(size, " ");

  function fixture(value) {
    const storage = {
      getItem: () => value,
      setItem: () => assert.fail("unexpected write"),
      removeItem: () => { value = null; },
    };
    return { store: create({ storageProvider: () => storage }), storage, replace: (next) => { value = next; } };
  }

  test(`${collection} preserves every future root declaration and uninspected bytes`, () => {
    const late = JSON.stringify({ padding: "é".repeat(8_200), schemaVersion: version + 1 });
    assert.equal(Buffer.byteLength(late), 16_432);
    const contradictory = `{${future},${supported},${items}}`;
    if (collection === "comparisons") assert.equal(Buffer.byteLength(contradictory), 54);
    const atBoundary = `{"pad":"","constructor":null,${escapedFuture},${supported}}`;
    for (const source of [
      late, contradictory, `{${supported},${escapedFuture},${items}}`,
      atBoundary.replace('""', `"${"x".repeat(65_536 - atBoundary.length)}"`),
      padded(65_537), "é".repeat(32_769),
    ]) {
      const { store, storage } = fixture(source);
      assert.equal(store.hydrate().storageStatus, "future");
      assert.deepEqual(store.add("Locale", null), { ok: false, reason: "readonly" });
      assert.deepEqual(store.reset(), { ok: false });
      assert.equal(storage.getItem(), source);
    }
  });

  test(`${collection} compares the declared version before floating-point rounding`, () => {
    const newer = `${version}.0000000000000001`;
    const exponential = `${version}0000000000000001e-16`;
    assert.equal(Number(newer), version);
    assert.equal(Number(exponential), version);
    for (const literal of [newer, exponential]) {
      const field = `"schemaVersion":${literal}`;
      for (const fields of [field, `${field},${supported}`, `${supported},${field}`]) {
        const source = `{${fields},${items}}`;
        const { store, storage } = fixture(source);
        assert.equal(store.hydrate().storageStatus, "future", source);
        assert.deepEqual(store.reset(), { ok: false });
        assert.equal(storage.getItem(), source);
      }
    }
    const lower = `${version - 1}.99999999999999999`;
    const unsupported = fixture(`{"schemaVersion":${lower},${items}}`);
    assert.equal(unsupported.store.hydrate().storageStatus, "corrupt");
    assert.deepEqual(unsupported.store.reset(), { ok: true, scope: "persisted" });
    for (const exact of [`${version}.0000000000000000`, `0.0${version}e2`]) {
      assert.equal(fixture(`{"schemaVersion":${exact},${items}}`).store.hydrate().storageStatus, "persisted");
    }
  });

  test(`${collection} refuses stale corrupt reset and recovers on external replacement`, () => {
    const { store, storage, replace } = fixture("{broken");
    assert.equal(store.hydrate().storageStatus, "corrupt");
    const protectedBytes = `{${escapedFuture},${supported},${items}}`;
    replace(protectedBytes);
    assert.deepEqual(store.reset(), { ok: false });
    assert.equal(store.getSnapshot().storageStatus, "future");
    assert.deepEqual(store.reset(), { ok: false });
    assert.equal(storage.getItem(), protectedBytes);

    replace(valid);
    store.reconcileStorageEvent({ key: store.storageKey, newValue: protectedBytes, storageArea: storage });
    assert.equal(store.getSnapshot().storageStatus, "persisted");
    assert.equal(storage.getItem(), valid);
  });

  test(`${collection} preserves admission and explicit recovery within the inspection budget`, () => {
    assert.equal(fixture(padded(16_384)).store.hydrate().storageStatus, "persisted");
    for (const source of [
      padded(16_385), padded(65_536),
      `{${supported},${supported},${items}}`,
      `{${supported},"nested":[{${future}}],"text":${JSON.stringify(`},${future},{`)},${supported}}`,
      `[{${future}}]`, `{${future},`,
    ]) {
      const { store, storage } = fixture(source);
      assert.equal(store.hydrate().storageStatus, "corrupt");
      assert.equal(storage.getItem(), source);
      assert.deepEqual(store.reset(), { ok: true, scope: "persisted" });
      assert.equal(storage.getItem(), null);
    }
  });
}
