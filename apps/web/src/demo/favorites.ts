import { parseListingId, type ListingId } from "@auto-world/vehicle-schema";
import { readStoredEnvelope } from "./stored-envelope.ts";
import { demoStorageKeys, type DemoStorageNamespace } from "./storage-namespace.ts";

export const DEMO_FAVORITES_KEY = demoStorageKeys("offline").favorites;
export const PROTOTYPE_FAVORITES_KEY = demoStorageKeys("prototype").favorites;
const byteLimit = 8_192;
const itemLimit = 100;

export type FavoritesStorageStatus = "unhydrated" | "persisted" | "session" | "corrupt" | "future" | "denied" | "quota";
export interface FavoritesSnapshot { readonly listingIds: readonly ListingId[]; readonly storageStatus: FavoritesStorageStatus; readonly canUndo: boolean }
export interface FavoritesStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
export interface FavoritesStorageEvent { readonly key: string | null; readonly newValue: string | null; readonly storageArea?: FavoritesStorage | null }
export interface FavoritesEventTarget { addEventListener(type: "storage", listener: (event: FavoritesStorageEvent) => void): void; removeEventListener(type: "storage", listener: (event: FavoritesStorageEvent) => void): void }
export interface FavoritesStore {
  readonly storageKey: string;
  getSnapshot(): FavoritesSnapshot;
  getServerSnapshot(): FavoritesSnapshot;
  subscribe(listener: () => void): () => void;
  hydrate(): FavoritesSnapshot;
  add(listingId: unknown): boolean;
  remove(listingId: unknown): boolean;
  undo(): boolean;
  reset(expected?: FavoritesSnapshot): boolean;
  reconcileStorageEvent(event: FavoritesStorageEvent): void;
}

type Decoded = { readonly kind: "valid"; readonly ids: readonly ListingId[] } | { readonly kind: "corrupt" } | { readonly kind: "future" };
const serverSnapshot: FavoritesSnapshot = Object.freeze({ listingIds: Object.freeze([]), storageStatus: "unhydrated", canUndo: false });

function decode(source: string | null): Decoded {
  if (source === null) return { kind: "valid", ids: [] };
  const envelope = readStoredEnvelope(source, 1, byteLimit, byteLimit);
  if (envelope.kind !== "object") return envelope;
  const value = envelope.value;
  if (value.schemaVersion !== 1) return { kind: "corrupt" };
  if (Object.keys(value).sort().join() !== "listingIds,schemaVersion" || !Array.isArray(value.listingIds) || value.listingIds.length > itemLimit) return { kind: "corrupt" };
  const ids: ListingId[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < value.listingIds.length; index += 1) {
    if (!(index in value.listingIds)) return { kind: "corrupt" };
    const parsed = parseListingId(value.listingIds[index]);
    if (!parsed.success || seen.has(parsed.data)) return { kind: "corrupt" };
    seen.add(parsed.data);
    ids.push(parsed.data);
  }
  // Exact V1 round-trip also rejects duplicate members and noncanonical JSON.
  if (encode(ids) !== source) return { kind: "corrupt" };
  return { kind: "valid", ids: Object.freeze(ids) };
}
function encode(ids: readonly ListingId[]): string | undefined {
  const value = JSON.stringify({ schemaVersion: 1, listingIds: ids });
  return new TextEncoder().encode(value).byteLength <= byteLimit ? value : undefined;
}
function failureStatus(error: unknown): FavoritesStorageStatus {
  return typeof error === "object" && error !== null && (error as { name?: unknown }).name === "QuotaExceededError" ? "quota" : "denied";
}

export function hasSessionFavorites(status: FavoritesStorageStatus): boolean {
  return status === "session" || status === "quota" || status === "denied";
}

type FavoriteEdit = "append" | "remove" | "restore";

function mergeSessionEdits(current: readonly ListingId[], local: readonly ListingId[], edited: ReadonlyMap<ListingId, FavoriteEdit>): ListingId[] {
  const merged = current.filter((id) => !edited.has(id));
  // Undo restores a slot even when the peer appended a new, as-yet unseen last item.
  const positioned = local.filter((id) => edited.get(id) !== "append");
  for (const [index, id] of positioned.entries()) {
    if (edited.get(id) === "restore") merged.splice(index, 0, id);
  }
  // Insert private additions in click order before their next surviving neighbour, or at the end.
  let position = merged.length;
  for (let index = local.length - 1; index >= 0; index--) {
    const id = local[index]!;
    if (edited.get(id) === "append") merged.splice(position, 0, id);
    else {
      const anchor = merged.indexOf(id);
      if (anchor >= 0) position = anchor;
    }
  }
  return merged;
}

export function createFavoritesStore(options: { readonly storageProvider?: () => FavoritesStorage | null; readonly eventTarget?: FavoritesEventTarget; readonly namespace?: DemoStorageNamespace } = {}): FavoritesStore {
  const storageProvider = options.storageProvider ?? (() => typeof window === "undefined" ? null : window.localStorage);
  const storageKey = demoStorageKeys(options.namespace).favorites;
  let ids: readonly ListingId[] = Object.freeze([]);
  let storageStatus: FavoritesStorageStatus = "unhydrated";
  let removal: { readonly id: ListingId; readonly index: number } | undefined;
  let snapshot: FavoritesSnapshot = serverSnapshot;
  let storage: FavoritesStorage | null | undefined;
  let observedBytes: string | null | undefined;
  let storageAuthority = false;
  let sessionEdits: Map<ListingId, FavoriteEdit> | undefined;
  const listeners = new Set<() => void>();
  const update = (nextIds: readonly ListingId[], nextStatus: FavoritesStorageStatus, nextRemoval: typeof removal): void => {
    ids = Object.freeze([...nextIds]);
    storageStatus = nextStatus;
    removal = nextRemoval !== undefined && !ids.includes(nextRemoval.id) && ids.length < itemLimit ? nextRemoval : undefined;
    snapshot = Object.freeze({ listingIds: ids, storageStatus, canUndo: removal !== undefined });
    for (const listener of listeners) listener();
  };
  const resolveStorage = (): FavoritesStorage | null => {
    if (storage !== undefined) return storage;
    try { storage = storageProvider(); } catch { storage = null; }
    return storage;
  };
  const readCurrent = (target: FavoritesStorage): boolean => {
    let bytes: string | null;
    try { bytes = target.getItem(storageKey); }
    catch (error) {
      observedBytes = undefined;
      storageAuthority = false;
      update(ids, failureStatus(error), removal);
      return false;
    }
    if (storageStatus === "persisted" && bytes === observedBytes) return true;
    observedBytes = bytes;
    const decoded = decode(bytes);
    storageAuthority = decoded.kind === "valid";
    if (decoded.kind !== "valid") update(ids, decoded.kind, removal);
    else if (sessionEdits !== undefined) {
      const merged = mergeSessionEdits(decoded.ids, ids, sessionEdits);
      update(merged.length <= itemLimit ? merged : ids, "session", removal);
    } else update(decoded.ids, "persisted", removal);
    return true;
  };
  const refreshForMutation = (): void => {
    // Recovery from a failed write rebases the pending edits in commitEdit.
    if (storageStatus === "persisted" && storage) readCurrent(storage);
  };
  const commitEdit = (next: readonly ListingId[], edited: ListingId, edit: FavoriteEdit, nextRemoval: typeof removal): void => {
    sessionEdits?.set(edited, edit);
    if (!storageAuthority) {
      update(next, storageStatus === "future" || storageStatus === "corrupt" ? storageStatus : "session", nextRemoval);
      return;
    }
    const target = resolveStorage();
    if (target === null) { update(next, "session", nextRemoval); return; }
    let candidate = next;
    try {
      const edits = sessionEdits;
      if (edits !== undefined) {
        observedBytes = target.getItem(storageKey);
        const current = decode(observedBytes);
        if (current.kind !== "valid") {
          storageAuthority = false;
          update(next, current.kind, nextRemoval);
          return;
        }
        candidate = mergeSessionEdits(current.ids, next, edits);
      }
      const value = candidate.length <= itemLimit ? encode(candidate) : undefined;
      if (value === undefined) {
        sessionEdits ??= new Map([[edited, edit]]);
        update(next, "quota", nextRemoval);
        return;
      }
      target.setItem(storageKey, value);
      observedBytes = value;
    } catch (error) {
      sessionEdits ??= new Map([[edited, edit]]);
      storageAuthority = false;
      update(next, failureStatus(error), nextRemoval);
      return;
    }
    sessionEdits = undefined;
    update(candidate, "persisted", nextRemoval);
  };
  const reconcileStorageEvent = (event: FavoritesStorageEvent): void => {
    if (storageStatus === "unhydrated") return;
    if ((event.key !== null && event.key !== storageKey) || (event.storageArea !== undefined && event.storageArea !== storage)) return;
    if (storage) readCurrent(storage);
  };
  options.eventTarget?.addEventListener("storage", reconcileStorageEvent);
  const store: FavoritesStore = {
    storageKey,
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
    hydrate() {
      if (sessionEdits !== undefined) return snapshot;
      const target = resolveStorage();
      if (target === null) update(ids, "denied", removal);
      else readCurrent(target);
      return snapshot;
    },
    add(input: unknown) {
      const parsed = parseListingId(input);
      if (!parsed.success) return false;
      refreshForMutation();
      if (ids.includes(parsed.data) || ids.length >= itemLimit) return false;
      const next = [...ids, parsed.data];
      commitEdit(next, parsed.data, "append", removal);
      return true;
    },
    remove(input: unknown) {
      const parsed = parseListingId(input);
      if (!parsed.success) return false;
      refreshForMutation();
      const index = ids.indexOf(parsed.data);
      if (index < 0) return false;
      const next = ids.filter((id) => id !== parsed.data);
      commitEdit(next, parsed.data, "remove", { id: parsed.data, index });
      return true;
    },
    undo() {
      refreshForMutation();
      if (removal === undefined) return false;
      const next = [...ids];
      next.splice(Math.min(removal.index, next.length), 0, removal.id);
      commitEdit(next, removal.id, "restore", undefined);
      return true;
    },
    reset(expected = snapshot) {
      if (expected !== snapshot || storageStatus === "future") return false;
      const target = resolveStorage();
      if (target === null) { update([], "session", undefined); return true; }
      const sessionOnly = hasSessionFavorites(storageStatus);
      const previousBytes = observedBytes;
      if (!readCurrent(target) || snapshot.storageStatus === "future") return false;
      if (previousBytes !== observedBytes) return false;
      if (sessionOnly) {
        // A private edit can hide a persisted favorite when the merged list exceeds capacity.
        const durable = decode(observedBytes ?? null);
        if (durable.kind !== "valid") return false;
        sessionEdits = undefined;
        update(durable.ids, "persisted", undefined);
        return true;
      }
      try {
        target.removeItem(storageKey);
        observedBytes = null;
        sessionEdits = undefined;
        storageAuthority = true;
        update([], "persisted", undefined);
        return true;
      } catch (error) { storageAuthority = false; update(ids, failureStatus(error), removal); return false; }
    },
    reconcileStorageEvent,
  };
  return Object.freeze(store);
}
