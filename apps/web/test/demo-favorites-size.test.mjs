import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { createFavoritesStore, DEMO_FAVORITES_KEY, PROTOTYPE_FAVORITES_KEY } from "../.test-dist/src/demo/favorites.js";

function paddedJson(size, version) {
  const envelope = (padding) => JSON.stringify({ padding, schemaVersion: version });
  const remaining = size - Buffer.byteLength(envelope(""));
  const source = envelope("é".repeat(Math.floor(remaining / 2)) + "x".repeat(remaining % 2));
  assert.equal(Buffer.byteLength(source), size);
  return source;
}

for (const [namespace, key] of [["offline", DEMO_FAVORITES_KEY], ["prototype", PROTOTYPE_FAVORITES_KEY]]) {
  for (const size of [8_191, 8_192, 8_193, 1_000_000]) {
    for (const version of [1, 2]) {
      test(`${namespace}: V${version} at ${size} UTF-8 bytes`, () => {
        const source = paddedJson(size, version);
        const resetAllowed = version === 1 && size <= 8_192;
        const status = resetAllowed ? "corrupt" : "future";
        const values = new Map([[key, source]]);
        const storage = {
          getItem: (name) => values.get(name) ?? null,
          setItem: (name, value) => values.set(name, value),
          removeItem: (name) => values.delete(name),
        };
        const store = createFavoritesStore({ namespace, storageProvider: () => storage });
        assert.equal(store.storageKey, key);
        assert.equal(store.hydrate().storageStatus, status);
        assert.deepEqual(store.getSnapshot().listingIds, []);
        assert.equal(store.add("lst_session"), true);
        assert.equal(store.remove("lst_session"), true);
        assert.equal(store.undo(), true);
        assert.deepEqual(store.getSnapshot().listingIds, ["lst_session"]);
        assert.equal(store.getSnapshot().storageStatus, status);
        assert.equal(values.get(key), source);
        assert.equal(store.reset(), resetAllowed);
        assert.equal(values.get(key), resetAllowed ? undefined : source);

        // A protected value can also arrive after hydration of a writable key.
        values.delete(key);
        assert.equal(store.hydrate().storageStatus, "persisted");
        values.set(key, source);
        store.reconcileStorageEvent({ key, newValue: source, storageArea: storage });
        assert.equal(store.getSnapshot().storageStatus, status);
        assert.equal(store.reset(), resetAllowed);
        assert.equal(values.get(key), resetAllowed ? undefined : source);
      });
    }
  }
}

test("future formats can introduce members forbidden by the V1 schema", () => {
  const source = '{"constructor":{},"schemaVersion":2}';
  const store = createFavoritesStore({ storageProvider: () => ({
    getItem: () => source, setItem: assert.fail, removeItem: assert.fail,
  }) });
  assert.equal(store.hydrate().storageStatus, "future");
  assert.equal(store.reset(), false);
});

test("duplicate V1 members still require explicit recovery", () => {
  const source = '{"schemaVersion":1,"schemaVersion":1,"listingIds":[]}';
  let value = source;
  const store = createFavoritesStore({ storageProvider: () => ({
    getItem: () => value, setItem: assert.fail, removeItem: () => { value = null; },
  }) });
  assert.equal(store.hydrate().storageStatus, "corrupt");
  assert.equal(value, source);
  assert.equal(store.reset(), true);
  assert.equal(value, null);
});

test("a future top-level version protects duplicate markers in either order", () => {
  for (const [source, expected] of [
    ['{"schemaVersion":1.0000000000000001,"listingIds":[]}', "future"],
    ['{"schemaVersion":10000000000000001e-16,"schemaVersion":1,"listingIds":[]}', "future"],
    ['{"schemaVersion":2,"schemaVersion":1,"listingIds":[]}', "future"],
    ['{"schemaVersion":1,"schemaVersion":2,"listingIds":[]}', "future"],
    [String.raw`{"schema\u0056ersion":2e0,"schemaVersion":1,"listingIds":[]}`, "future"],
    ['{"schemaVersion":2,"schemaVersion":null}', "future"],
    ['{"schemaVersion":1,"nested":[{"schemaVersion":2}],"listingIds":[]}', "corrupt"],
    [String.raw`{"schemaVersion":1,"note":"\"schemaVersion\":2","listingIds":[]}`, "corrupt"],
    ['{"schemaVersion":1,"schemaVersion":1,"listingIds":[]}', "corrupt"],
  ]) {
    for (const action of ["hydrate", "notify"]) {
      let value = action === "hydrate" ? source : null;
      let writes = 0;
      const storage = { getItem: () => value, setItem: assert.fail, removeItem: () => { writes++; value = null; } };
      const store = createFavoritesStore({ storageProvider: () => storage });
      store.hydrate();
      if (action === "notify") {
        value = source;
        store.reconcileStorageEvent({ key: store.storageKey, newValue: source, storageArea: storage });
      }
      assert.equal(store.getSnapshot().storageStatus, expected, source);
      assert.equal(store.add("lst_session"), true);
      assert.equal(value, source);
      assert.equal(store.reset(), expected === "corrupt");
      assert.equal(value, expected === "future" ? source : null);
      assert.equal(writes, expected === "future" ? 0 : 1);
    }
  }
});
