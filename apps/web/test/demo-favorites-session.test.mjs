/* global DOMException */
import assert from "node:assert/strict";
import test from "node:test";
import { createFavoritesStore } from "../.test-dist/src/demo/favorites.js";

function tabs(initialIds = [], namespace = "offline") {
  let bytes = JSON.stringify({ schemaVersion: 1, listingIds: initialIds });
  const open = (rejectWrite = false) => {
    let writeAttempts = 0;
    const storage = {
      getItem: () => bytes,
      setItem(_key, value) {
        writeAttempts++;
        if (rejectWrite) throw new DOMException("full", "QuotaExceededError");
        bytes = value;
      },
      removeItem() { bytes = null; },
    };
    const store = createFavoritesStore({ namespace, storageProvider: () => storage });
    store.hydrate();
    return {
      store,
      notify(value = bytes) { store.reconcileStorageEvent({ key: store.storageKey, newValue: value, storageArea: storage }); },
      writes: () => writeAttempts,
      allowWrites() { rejectWrite = false; },
    };
  };
  return { open, saved: () => open().store.getSnapshot().listingIds, replaceBytes(value) { bytes = value; } };
}

for (const namespace of ["offline", "prototype"]) {
  test(`discarding private edits reveals the full peer list in ${namespace}`, () => {
    const initial = Array.from({ length: 99 }, (_, index) => `lst_${index}`);
    const { open, saved } = tabs(initial, namespace);
    const a = open(true);
    a.store.add("lst_private");
    const confirmed = a.store.getSnapshot();
    open().store.add("lst_peer");
    const durable = [...initial, "lst_peer"];
    a.notify();
    assert.equal(a.store.reset(confirmed), false);
    const session = a.store.getSnapshot();
    assert.equal(session.listingIds.includes("lst_peer"), false);
    assert.equal(a.store.reset(session), true);
    assert.deepEqual(saved(), durable);
    assert.deepEqual(a.store.getSnapshot().listingIds, durable);
    assert.equal(a.store.getSnapshot().storageStatus, "persisted");
    assert.equal(a.store.reset(a.store.getSnapshot()), true);
    assert.deepEqual(saved(), []);
  });

  test(`a peer notification preserves a failed add and its session qualification in ${namespace}`, () => {
    const { open, saved } = tabs([], namespace);
    const a = open(true);
    const b = open();
    assert.equal(a.store.add("lst_local"), true);
    assert.equal(a.store.getSnapshot().storageStatus, "quota");
    assert.equal(b.store.add("lst_peer"), true);
    a.notify();
    assert.ok(a.store.getSnapshot().listingIds.includes("lst_local"));
    assert.deepEqual(a.store.hydrate().listingIds, ["lst_peer", "lst_local"]);
    assert.equal(a.store.getSnapshot().storageStatus, "session");
    assert.equal(a.writes(), 1);
    assert.deepEqual(b.store.getSnapshot().listingIds, ["lst_peer"]);
    assert.deepEqual(saved(), ["lst_peer"]);
  });
}

test("recovery replays removals and additions over the latest bytes, including a delayed notification", () => {
  const { open, saved } = tabs(["lst_remove", "lst_base"]);
  const a = open(true);
  const b = open();
  assert.equal(a.store.remove("lst_remove"), true);
  assert.equal(a.store.add("lst_local"), true);
  b.store.add("lst_peer");
  a.notify();
  assert.deepEqual(a.store.getSnapshot().listingIds, ["lst_base", "lst_peer", "lst_local"]);
  assert.deepEqual(saved(), ["lst_remove", "lst_base", "lst_peer"]);
  a.allowWrites();
  b.store.remove("lst_base");
  b.store.add("lst_late");
  a.store.add("lst_next");
  const expected = ["lst_peer", "lst_late", "lst_local", "lst_next"];
  assert.deepEqual(saved(), expected);
  assert.deepEqual(a.store.getSnapshot().listingIds, expected);
  assert.equal(a.store.getSnapshot().storageStatus, "persisted");
  b.notify();
  assert.deepEqual(b.store.getSnapshot().listingIds, expected);
});

test("undo after a failed removal restores its position and preserves a peer addition", () => {
  const { open, saved } = tabs(["lst_first", "lst_last"]);
  const a = open(true);
  const b = open();
  a.store.remove("lst_first");
  b.store.add("lst_peer");
  a.notify();
  assert.deepEqual(a.store.getSnapshot(), { listingIds: ["lst_last", "lst_peer"], storageStatus: "session", canUndo: true });
  a.allowWrites();
  assert.equal(a.store.undo(), true);
  assert.deepEqual(saved(), ["lst_first", "lst_last", "lst_peer"]);
});

for (const undoBeforeRecovery of [false, true]) {
  test(`undo restores the last slot across a delayed peer addition (undo before recovery: ${undoBeforeRecovery})`, () => {
    const { open, saved } = tabs(["lst_first", "lst_last"]);
    const a = open(true);
    const b = open();
    a.store.remove("lst_last");
    b.store.remove("lst_last");
    if (undoBeforeRecovery) assert.equal(a.store.undo(), true);
    a.notify();
    b.store.add("lst_peer");
    const delayed = JSON.stringify({ schemaVersion: 1, listingIds: saved() });
    a.allowWrites();
    const expected = ["lst_first", "lst_last", "lst_peer"];
    if (undoBeforeRecovery) {
      assert.equal(a.store.add("lst_recovered"), true);
      expected.push("lst_recovered");
    } else {
      assert.equal(a.store.undo(), true);
    }
    assert.deepEqual(saved(), expected);
    const writes = a.writes();
    a.notify(delayed);
    assert.deepEqual(a.store.getSnapshot(), { listingIds: expected, storageStatus: "persisted", canUndo: false });
    assert.equal(a.writes(), writes);
    assert.equal(a.store.add("lst_next"), true);
    assert.deepEqual(saved(), [...expected, "lst_next"]);
  });
}

test("recovery at capacity keeps the local edit private until the merged write fits", () => {
  const initial = Array.from({ length: 98 }, (_, index) => `lst_${index}`);
  const { open, saved } = tabs(initial);
  const a = open(true);
  const b = open();
  a.store.add("lst_local");
  b.store.add("lst_peer");
  a.notify(); // exactly 100 in A's session
  assert.equal(a.store.getSnapshot().listingIds.length, 100);
  assert.equal(a.store.add("lst_extra"), false);
  b.store.add("lst_late"); // not yet delivered
  a.allowWrites();
  a.store.remove("lst_0"); // 100 after rebasing
  assert.equal(a.store.getSnapshot().storageStatus, "persisted");
  assert.deepEqual(saved(), [...initial.slice(1), "lst_peer", "lst_late", "lst_local"]);
});

test("a full peer list is never truncated to persist a private favorite", () => {
  const { open, saved } = tabs();
  const a = open(true);
  const b = open();
  a.store.add("lst_local");
  const full = Array.from({ length: 100 }, (_, index) => `lst_full_${index}`);
  for (const id of full) b.store.add(id);
  a.notify();
  a.allowWrites();
  a.store.add("lst_next");
  assert.deepEqual(a.store.getSnapshot().listingIds, ["lst_local", "lst_next"]);
  assert.equal(a.store.getSnapshot().storageStatus, "quota");
  assert.deepEqual(saved(), full);
  b.store.remove(full[0]);
  a.store.remove("lst_next");
  assert.equal(a.store.getSnapshot().storageStatus, "persisted");
  assert.deepEqual(saved(), [...full.slice(1), "lst_local"]);
});

test("recovery protects newer or corrupt storage even before its notification arrives", () => {
  for (const [bytes, status] of [['{"schemaVersion":2}', "future"], ["{bad", "corrupt"]]) {
    const { open, replaceBytes } = tabs();
    const a = open(true);
    a.store.add("lst_local");
    a.notify();
    replaceBytes(bytes);
    a.allowWrites();
    a.store.add("lst_next");
    assert.equal(a.store.getSnapshot().storageStatus, status);
    assert.deepEqual(a.store.getSnapshot().listingIds, ["lst_local", "lst_next"]);
    assert.equal(a.writes(), 1);
    assert.equal(open().store.getSnapshot().storageStatus, status);
  }
});

test("session removals survive peer deletion and re-addition until a successful write", () => {
  const { open, saved } = tabs(["lst_shared"]);
  const a = open(true);
  const b = open();
  a.store.remove("lst_shared");
  b.store.reset();
  a.notify();
  b.store.add("lst_shared");
  a.notify();
  assert.deepEqual(a.store.getSnapshot().listingIds, []);
  assert.deepEqual(saved(), ["lst_shared"]);
  a.allowWrites();
  a.store.add("lst_local");
  assert.deepEqual(saved(), ["lst_local"]);
});

test("a confirmed reset protects a future version and clears private edits after recovery", () => {
  const { open, replaceBytes, saved } = tabs(["lst_initial"]);
  const a = open(true);
  a.store.remove("lst_initial");
  replaceBytes('{"schemaVersion":2}');
  assert.equal(a.store.reset(), false);
  assert.equal(open().store.getSnapshot().storageStatus, "future");
  replaceBytes(null);
  a.notify();
  assert.equal(a.store.reset(), true);
  assert.deepEqual(a.store.getSnapshot(), { listingIds: [], storageStatus: "persisted", canUndo: false });
  const b = open();
  b.store.add("lst_initial");
  a.notify();
  assert.deepEqual(a.store.getSnapshot().listingIds, saved());
});
