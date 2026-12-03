/* global DOMException */
import assert from "node:assert/strict";
import test from "node:test";
import { createFavoritesStore, DEMO_FAVORITES_KEY, PROTOTYPE_FAVORITES_KEY } from "../.test-dist/src/demo/favorites.js";

function memory(initial = null, storageKey = DEMO_FAVORITES_KEY) {
  let value = initial;
  return { get value() { return value; }, getItem(key) { assert.equal(key, storageKey); return value; }, setItem(key, next) { assert.equal(key, storageKey); value = next; }, removeItem(key) { assert.equal(key, storageKey); value = null; } };
}

function replaceAndNotify(store, storage, bytes) {
  storage.setItem(store.storageKey, bytes);
  store.reconcileStorageEvent({ key: store.storageKey, newValue: bytes, storageArea: storage });
}

for (const [namespace, key] of [["offline", DEMO_FAVORITES_KEY], ["prototype", PROTOTYPE_FAVORITES_KEY]]) {
  test(`a stale clear preserves the replacement until confirmed again in ${namespace}`, () => {
    const initial = JSON.stringify({ schemaVersion: 1, listingIds: ["lst_first"] });
    const added = JSON.stringify({ schemaVersion: 1, listingIds: ["lst_first", "lst_second"] });
    for (const [before, after] of [[initial, added], ["{bad", added], [initial, null], ["{bad", "{other"]]) {
      for (const notified of [false, true]) {
        const storage = memory(before, key);
        const store = createFavoritesStore({ namespace, storageProvider: () => storage });
        const confirmed = store.hydrate();
        if (after === null) storage.removeItem(key);
        else storage.setItem(key, after);
        if (notified) store.reconcileStorageEvent({ key, newValue: after, storageArea: storage });
        assert.equal(store.reset(confirmed), false);
        assert.equal(storage.value, after);
        if (after === added) assert.deepEqual(store.getSnapshot().listingIds, ["lst_first", "lst_second"]);
        assert.equal(store.reset(store.getSnapshot()), true);
        assert.equal(storage.value, null);
      }
    }
  });

  test(`successive favorite edits before storage notification converge in ${namespace}`, () => {
    const storage = memory(null, key);
    const open = () => {
      const store = createFavoritesStore({ namespace, storageProvider: () => storage });
      store.hydrate();
      return store;
    };
    const a = open();
    const b = open();
    const event = () => ({ key, newValue: storage.value, storageArea: storage });
    assert.equal(a.add("lst_first"), true);
    const firstWrite = event();
    assert.equal(b.add("lst_second"), true);
    const secondWrite = event();
    const both = ["lst_first", "lst_second"];
    assert.deepEqual(open().getSnapshot().listingIds, both);
    a.reconcileStorageEvent(secondWrite);
    b.reconcileStorageEvent(firstWrite);
    assert.deepEqual(a.getSnapshot().listingIds, both);
    assert.deepEqual(b.getSnapshot().listingIds, both);

    assert.equal(a.add("lst_third"), true);
    assert.equal(b.remove("lst_second"), true);
    assert.deepEqual(open().getSnapshot().listingIds, ["lst_first", "lst_third"]);
    assert.equal(a.add("lst_fourth"), true);
    assert.equal(b.undo(), true);
    const restored = [...both, "lst_third", "lst_fourth"];
    a.reconcileStorageEvent(event());
    b.reconcileStorageEvent(secondWrite);
    assert.deepEqual(a.getSnapshot().listingIds, restored);
    assert.deepEqual(b.getSnapshot().listingIds, restored);
    assert.deepEqual(open().getSnapshot().listingIds, restored);
  });
}

test("favorites persist canonical insertion order and undo against current cross-tab state", () => {
  const storage = memory();
  const store = createFavoritesStore({ storageProvider: () => storage });
  assert.equal(store.getServerSnapshot().storageStatus, "unhydrated");
  assert.equal(store.hydrate().storageStatus, "persisted");
  assert.equal(store.add("lst_first"), true);
  assert.equal(store.add("lst_second"), true);
  assert.equal(store.remove("lst_first"), true);
  replaceAndNotify(store, storage, JSON.stringify({ schemaVersion: 1, listingIds: ["lst_second", "lst_third"] }));
  assert.equal(store.undo(), true);
  assert.deepEqual(store.getSnapshot().listingIds, ["lst_first", "lst_second", "lst_third"]);
  assert.deepEqual(JSON.parse(storage.value), { schemaVersion: 1, listingIds: ["lst_first", "lst_second", "lst_third"] });
});

test("future and corrupt values are preserved until an allowed explicit reset", () => {
  const futureBytes = '{"schemaVersion":2,"listingIds":["lst_future"],"newPolicy":{"mode":"future"}}';
  const futureStorage = memory(futureBytes);
  const future = createFavoritesStore({ storageProvider: () => futureStorage });
  assert.equal(future.hydrate().storageStatus, "future");
  assert.equal(future.add("lst_session"), true);
  assert.equal(futureStorage.value, futureBytes);
  assert.equal(future.reset(), false);
  assert.equal(futureStorage.value, futureBytes);

  const corruptStorage = memory('{"schemaVersion":1,"listingIds":["lst_a","lst_a"]}');
  const corrupt = createFavoritesStore({ storageProvider: () => corruptStorage });
  assert.equal(corrupt.hydrate().storageStatus, "corrupt");
  assert.equal(corrupt.reset(), true);
  assert.equal(corruptStorage.value, null);
});

test("denied and quota storage stay explicit while session favorites remain usable", () => {
  const denied = createFavoritesStore({ storageProvider() { throw new DOMException("denied", "SecurityError"); } });
  assert.equal(denied.hydrate().storageStatus, "denied");
  assert.equal(denied.add("lst_session"), true);
  assert.deepEqual(denied.getSnapshot().listingIds, ["lst_session"]);
  assert.equal(denied.getSnapshot().storageStatus, "session");
  const quotaStorage = memory();
  quotaStorage.setItem = () => { throw new DOMException("quota", "QuotaExceededError"); };
  const quota = createFavoritesStore({ storageProvider: () => quotaStorage });
  quota.hydrate();
  quota.add("lst_quota");
  assert.equal(quota.getSnapshot().storageStatus, "quota");
  quota.reconcileStorageEvent({ key: quota.storageKey, newValue: null, storageArea: quotaStorage });
  assert.equal(quota.add("lst_another"), true);
  assert.deepEqual(quota.getSnapshot().listingIds, ["lst_quota", "lst_another"]);
  assert.equal(quotaStorage.value, null);
});

test("a failed read quarantines writes until explicit recovery", () => {
  let original = '{"schemaVersion":1,"listingIds":["lst_existing"]}';
  let writes = 0;
  const storage = {
    getItem() { throw new DOMException("denied", "SecurityError"); },
    setItem(_key, value) { writes += 1; original = value; },
    removeItem() { original = null; },
  };
  const store = createFavoritesStore({ storageProvider: () => storage });
  assert.equal(store.hydrate().storageStatus, "denied");
  assert.equal(store.add("lst_session"), true);
  assert.equal(store.getSnapshot().storageStatus, "session");
  assert.equal(writes, 0);
  assert.equal(original, '{"schemaVersion":1,"listingIds":["lst_existing"]}');
  store.reconcileStorageEvent({ key: DEMO_FAVORITES_KEY, newValue: original, storageArea: storage });
  assert.equal(writes, 0);
  assert.equal(store.getSnapshot().storageStatus, "denied");
  storage.getItem = () => original;
  store.reconcileStorageEvent({ key: DEMO_FAVORITES_KEY, newValue: null, storageArea: storage });
  assert.equal(store.add("lst_after_recovery"), true);
  assert.deepEqual(store.getSnapshot().listingIds, ["lst_existing", "lst_after_recovery"]);
  assert.equal(writes, 1);
});

test("cross-tab reconciliation clears undo when restoration is no longer applicable", () => {
  const storage = memory();
  const store = createFavoritesStore({ storageProvider: () => storage });
  store.hydrate();
  store.add("lst_removed");
  store.add("lst_base");
  store.remove("lst_removed");
  assert.equal(store.getSnapshot().canUndo, true);
  replaceAndNotify(store, storage, JSON.stringify({ schemaVersion: 1, listingIds: ["lst_removed", "lst_base"] }));
  assert.equal(store.getSnapshot().canUndo, false);
  assert.equal(store.undo(), false);

  store.remove("lst_removed");
  assert.equal(store.getSnapshot().canUndo, true);
  const full = Array.from({ length: 100 }, (_, index) => `lst_full_${index}`);
  replaceAndNotify(store, storage, JSON.stringify({ schemaVersion: 1, listingIds: full }));
  assert.equal(store.getSnapshot().listingIds.length, 100);
  assert.equal(store.getSnapshot().canUndo, false);
  assert.equal(store.undo(), false);
});

test("favorites enforce exact shape, valid IDs and the 100 item ceiling", () => {
  const storage = memory();
  const store = createFavoritesStore({ storageProvider: () => storage });
  store.hydrate();
  for (let index = 0; index < 100; index += 1) assert.equal(store.add(`lst_${index}`), true);
  assert.equal(store.add("lst_100"), false);
  assert.equal(store.add("invalid"), false);
  assert.equal(store.getSnapshot().listingIds.length, 100);
  replaceAndNotify(store, storage, '{"schemaVersion":1,"listingIds":[],"tracking":"x"}');
  assert.equal(store.getSnapshot().storageStatus, "corrupt");
  assert.equal(store.getSnapshot().listingIds.length, 100);
  replaceAndNotify(store, storage, '{ "schemaVersion":1,"listingIds":[]}');
  assert.equal(store.getSnapshot().storageStatus, "corrupt");
});

test("unannounced corrupt and future bytes stay protected during edits and stale notifications", () => {
  for (const [status, bytes] of [["corrupt", "{"], ["future", '{"schemaVersion":2}']]) {
    const storage = memory();
    const store = createFavoritesStore({ storageProvider: () => storage });
    store.hydrate();
    storage.setItem(store.storageKey, bytes);
    assert.equal(store.add("lst_session"), true);
    store.reconcileStorageEvent({ key: store.storageKey, newValue: null, storageArea: storage });
    assert.equal(store.getSnapshot().storageStatus, status);
    assert.deepEqual(store.getSnapshot().listingIds, ["lst_session"]);
    assert.equal(storage.value, bytes);

    const staleReset = createFavoritesStore({ storageProvider: () => storage });
    storage.removeItem(store.storageKey);
    staleReset.hydrate();
    storage.setItem(store.storageKey, bytes);
    assert.equal(staleReset.reset(), false);
    assert.equal(staleReset.getSnapshot().storageStatus, status);
    assert.equal(storage.value, bytes);
  }
});

test("duplicate add and undo use current capacity and membership before notification", () => {
  const storage = memory();
  const a = createFavoritesStore({ storageProvider: () => storage });
  const b = createFavoritesStore({ storageProvider: () => storage });
  a.hydrate();
  b.hydrate();
  a.add("lst_first");
  assert.equal(b.add("lst_first"), false);
  assert.deepEqual(b.getSnapshot().listingIds, ["lst_first"]);
  assert.equal(b.remove("lst_first"), true);
  a.add("lst_first");
  assert.equal(b.undo(), false);
  assert.equal(b.getSnapshot().canUndo, false);
  b.remove("lst_first");
  const full = Array.from({ length: 100 }, (_, index) => `lst_full_${index}`);
  const bytes = JSON.stringify({ schemaVersion: 1, listingIds: full });
  storage.setItem(b.storageKey, bytes);
  assert.equal(b.undo(), false);
  assert.equal(b.add("lst_extra"), false);
  assert.deepEqual(b.getSnapshot().listingIds, full);
  assert.equal(storage.value, bytes);
});
