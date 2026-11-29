/* global DOMException */
import assert from "node:assert/strict";
import test from "node:test";
import { encodeComparisonLinkFragment } from "../.test-dist/src/demo/comparison-link.js";
import { createSavedComparisonStore } from "../.test-dist/src/demo/saved-comparisons.js";
import { createSavedSearchStore, getSavedSearchKey } from "../.test-dist/src/demo/saved-searches.js";

for (const { field, create, value, keyOf } of [
  {
    field: "comparisons", create: createSavedComparisonStore,
    value: (i) => encodeComparisonLinkFragment([`lst_private-${i}-a`, `lst_private-${i}-b`]),
    keyOf: (fragment) => fragment,
  },
  {
    field: "searches", create: createSavedSearchStore,
    value: (i) => ({ query: { schemaVersion: 2, sort: "listing_asc", mileageMaxKm: i } }),
    keyOf: getSavedSearchKey,
  },
]) {
  function tabs(errorName) {
    const bytes = new Map();
    const durable = {
      getItem: (key) => bytes.get(key) ?? null,
      setItem: (key, data) => bytes.set(key, data),
      removeItem: (key) => bytes.delete(key),
    };
    let attempts = 0;
    const local = {
      getItem: durable.getItem,
      setItem() { attempts++; throw new DOMException("write failed", errorName); },
      removeItem() { assert.fail("unexpected durable reset"); },
    };
    const open = (storage) => create({ storageProvider: () => storage });
    const a = open(local);
    const b = open(durable);
    const key = a.storageKey;
    const notify = () => a.reconcileStorageEvent({ key, storageArea: local, newValue: "stale" });
    const names = (store) => store.getSnapshot()[field].map((entry) => entry.name);
    b.hydrate();
    return { a, b, durable, local, key, notify, names, reload: () => open(durable).hydrate(), attempts: () => attempts };
  }

  test(`${field}: an external write preserves private additions, renames and removals`, () => {
    const { a, b, durable, key, notify, names, reload, attempts } = tabs("QuotaExceededError");
    b.add("Initial", value(1));
    b.add("À retirer", value(2));
    a.hydrate();
    assert.deepEqual(a.add("Mon choix", value(3)), { ok: true });
    assert.deepEqual(a.rename(keyOf(value(1)), "Privé", a.getSnapshot()), { ok: true, outcome: "renamed" });
    assert.equal(a.remove(keyOf(value(2))), true);
    const beforeEvent = a.getSnapshot();
    assert.equal(beforeEvent.canUndo, true);
    b.add("Choix du second onglet", value(4));
    const external = durable.getItem(key);
    notify();
    assert.deepEqual(names(a), ["Privé", "Mon choix"]);
    assert.equal(a.getSnapshot().storageStatus, "quota");
    assert.equal(a.getSnapshot().canUndo, false);
    assert.equal(a.undo(), undefined);
    assert.deepEqual(a.rename(keyOf(value(1)), "Périmé", beforeEvent), { ok: false, reason: "stale" });
    assert.deepEqual(a.add("Encore privé", value(5)), { ok: true });
    const fresh = reload();
    assert.equal(fresh.storageStatus, "persisted");
    assert.deepEqual(fresh[field].map((entry) => entry.name), ["Initial", "À retirer", "Choix du second onglet"]);
    assert.equal(durable.getItem(key), external);
    assert.equal(attempts(), 1);
  });

  for (const operation of ["rename", "remove"]) {
    test(`${field}: a failed durable ${operation} stays private across an external clear`, () => {
      const { a, b, durable, key, names, reload, attempts } = tabs("QuotaExceededError");
      b.add("Original", value(1));
      b.add("Autre", value(2));
      a.hydrate();
      if (operation === "rename") {
        assert.deepEqual(a.rename(keyOf(value(1)), "Privé", a.getSnapshot()), { ok: true, outcome: "renamed" });
      } else {
        assert.equal(a.remove(keyOf(value(1))), true);
      }
      assert.deepEqual(b.reset(), { ok: true, scope: "persisted" });
      a.reconcileStorageEvent({ key: null, newValue: null });
      assert.deepEqual(names(a), operation === "rename" ? ["Privé", "Autre"] : ["Autre"]);
      assert.equal(a.getSnapshot().storageStatus, "quota");
      assert.equal(a.getSnapshot().canUndo, false);
      assert.deepEqual(reload()[field], []);
      assert.equal(durable.getItem(key), null);
      assert.equal(attempts(), 1);
    });
  }

  test(`${field}: an action encountering protected bytes preserves them and later recovers the private view`, () => {
    const { a, durable, key, notify, names, attempts } = tabs("SecurityError");
    a.hydrate();
    assert.deepEqual(a.add("Session", value(1)), { ok: true });
    for (const [status, bytes] of [["corrupt", "{"], ["future", '{"schemaVersion":99}']]) {
      durable.setItem(key, bytes);
      assert.deepEqual(a.add("Refusé", value(2)), { ok: false, reason: "readonly" });
      assert.equal(a.getSnapshot().storageStatus, status);
      if (status === "future") assert.deepEqual(a.reset(), { ok: false });
      assert.equal(durable.getItem(key), bytes);
      durable.removeItem(key);
      notify();
      assert.deepEqual(names(a), ["Session"]);
      assert.equal(a.getSnapshot().storageStatus, "denied");
    }
    assert.equal(attempts(), 1);
  });

  test(`${field}: restored access delivers the remote version after a denied hydration`, () => {
    const { durable, key, names } = tabs("SecurityError");
    let accessible = false;
    const a = create({ storageProvider() {
      if (!accessible) throw new DOMException("access denied", "SecurityError");
      return durable;
    } });
    assert.equal(a.hydrate().storageStatus, "denied");
    assert.deepEqual(a.add("Session", value(1)), { ok: true });
    const beforeEvent = a.getSnapshot();
    accessible = true;
    const bytes = '{"schemaVersion":99}';
    durable.setItem(key, bytes);
    a.reconcileStorageEvent({ key, storageArea: durable, newValue: bytes });
    assert.notStrictEqual(a.getSnapshot(), beforeEvent);
    assert.equal(a.getSnapshot().storageStatus, "future");
    assert.deepEqual(a.reset(), { ok: false });
    assert.deepEqual(names(a), ["Session"]);
    assert.equal(durable.getItem(key), bytes);
  });

  test(`${field}: a pending private reset checks for a change before notification`, () => {
    const { a, b, durable, key, names, attempts } = tabs("QuotaExceededError");
    a.hydrate();
    assert.deepEqual(a.add("Session", value(1)), { ok: true });
    assert.deepEqual(b.add("Autre onglet", value(2)), { ok: true });
    const remote = durable.getItem(key);
    assert.deepEqual(a.reset(), { ok: false });
    assert.deepEqual(names(a), ["Session"]);
    assert.equal(a.getSnapshot().storageStatus, "quota");
    const future = '{"schemaVersion":99}';
    durable.setItem(key, future);
    assert.deepEqual(a.reset(), { ok: false });
    assert.equal(a.getSnapshot().storageStatus, "future");
    assert.deepEqual(names(a), ["Session"]);
    assert.equal(durable.getItem(key), future);
    durable.setItem(key, remote);
    a.reconcileStorageEvent({ key, newValue: remote });
    assert.deepEqual(a.reset(), { ok: true, scope: "session" });
    assert.deepEqual(names(a), []);
    assert.equal(durable.getItem(key), remote);
    assert.equal(attempts(), 1);
  });

  test(`${field}: a denied reset keeps corrupt bytes read-only and preserves the private list`, () => {
    const { a, local, durable, key, names, notify, attempts } = tabs("QuotaExceededError");
    a.hydrate();
    assert.deepEqual(a.add("Session", value(1)), { ok: true });
    durable.setItem(key, "{");
    notify();
    local.removeItem = () => { throw new DOMException("access denied", "SecurityError"); };
    assert.deepEqual(a.reset(), { ok: false });
    assert.equal(a.getSnapshot().storageStatus, "corrupt");
    assert.deepEqual(a.add("Bloqué", value(2)), { ok: false, reason: "readonly" });
    assert.equal(durable.getItem(key), "{");
    durable.removeItem(key);
    notify();
    assert.deepEqual(names(a), ["Session"]);
    assert.equal(a.getSnapshot().storageStatus, "quota");
    assert.equal(attempts(), 1);
  });
}
