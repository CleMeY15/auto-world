import { LISTING_FIELDS, LISTING_TEXT_MAX_LENGTH, type CorrectionInput, type CorrectionInputs, type ListingFieldName, type ReferenceMonth } from "@auto-world/listing-parser";

import { readStoredEnvelope } from "../demo/stored-envelope.ts";

/** Listings brought by the buyer and added to their comparison. Stays in this browser only. */
export const BROUGHT_LISTINGS_KEY = "auto-world.analyser.comparison.v1";
export const BROUGHT_LISTINGS_LIMIT = 3;
export const SOURCE_URL_MAX_LENGTH = 2_048;
const ADMISSION_BYTES = 262_144;
const INSPECTION_BYTES = 524_288;
const ID = /^bl_[0-9a-f]{16}$/u;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;

export interface BroughtListing {
  readonly id: string;
  readonly addedAt: string;
  readonly text: string;
  readonly sourceUrl?: string;
  readonly corrections: CorrectionInputs;
}

export type BroughtStorageStatus = "unhydrated" | "saved" | "session" | "corrupt" | "future";

export interface BroughtSnapshot {
  readonly listings: readonly BroughtListing[];
  readonly status: BroughtStorageStatus;
  /** Why the browser refused the last write, when it did. */
  readonly failure?: "quota" | "denied";
  /** Month used for age rules when the stored listings are analysed again. Set on hydration. */
  readonly reference?: ReferenceMonth;
}

export interface BroughtStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
/** The subset of the Web Locks API the store needs; shared by every tab of the origin. */
export interface BroughtLocks { request<T>(name: string, callback: () => T | Promise<T>): Promise<T> }
export const BROUGHT_LISTINGS_LOCK = "auto-world.analyser.comparison";
export interface BroughtStorageEvent { readonly key: string | null }

export type AddResult = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly reason: "full" | "duplicate" | "locked" | "invalid" };

export interface BroughtListingsStore {
  getSnapshot(): BroughtSnapshot;
  getServerSnapshot(): BroughtSnapshot;
  subscribe(listener: () => void): () => void;
  hydrate(): BroughtSnapshot;
  add(input: { readonly text: string; readonly sourceUrl?: string; readonly corrections?: CorrectionInputs }): Promise<AddResult>;
  remove(id: string): Promise<boolean>;
  updateCorrections(id: string, corrections: CorrectionInputs): Promise<boolean>;
  reset(): boolean;
  reconcileStorageEvent(event: BroughtStorageEvent): void;
}

const SERVER_SNAPSHOT: BroughtSnapshot = Object.freeze({ listings: Object.freeze([]), status: "unhydrated" });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decodeCorrection(value: unknown): CorrectionInput | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value).sort().join();
  if (keys !== "text" && keys !== "option,text") return undefined;
  if (typeof value.text !== "string" || value.text.length > 40) return undefined;
  if (value.option !== undefined && (typeof value.option !== "string" || value.option.length > 64)) return undefined;
  return Object.freeze(value.option === undefined ? { text: value.text } : { text: value.text, option: value.option });
}

export function sanitizeCorrections(value: unknown): CorrectionInputs | undefined {
  if (!isRecord(value)) return undefined;
  const allowed = new Set<string>(LISTING_FIELDS);
  const output: Partial<Record<ListingFieldName, CorrectionInput>> = {};
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) return undefined;
    const correction = decodeCorrection(value[key]);
    if (correction === undefined) return undefined;
    output[key as ListingFieldName] = correction;
  }
  return Object.freeze(output);
}

function decodeListing(value: unknown): BroughtListing | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value).sort().join();
  if (keys !== "addedAt,corrections,id,text" && keys !== "addedAt,corrections,id,sourceUrl,text") return undefined;
  if (typeof value.id !== "string" || !ID.test(value.id)) return undefined;
  if (typeof value.addedAt !== "string" || !ISO.test(value.addedAt) || Number.isNaN(Date.parse(value.addedAt))) return undefined;
  if (typeof value.text !== "string" || value.text.trim() === "" || value.text.length > LISTING_TEXT_MAX_LENGTH) return undefined;
  if (value.sourceUrl !== undefined && (typeof value.sourceUrl !== "string" || value.sourceUrl.length > SOURCE_URL_MAX_LENGTH)) return undefined;
  const corrections = sanitizeCorrections(value.corrections);
  if (corrections === undefined) return undefined;
  return Object.freeze({
    id: value.id,
    addedAt: value.addedAt,
    text: value.text,
    ...(value.sourceUrl === undefined ? {} : { sourceUrl: value.sourceUrl }),
    corrections,
  });
}

type Decoded = { readonly kind: "valid"; readonly listings: readonly BroughtListing[] } | { readonly kind: "corrupt" } | { readonly kind: "future" };

export function decodeBroughtListings(source: string | null): Decoded {
  if (source === null) return { kind: "valid", listings: Object.freeze([]) };
  const envelope = readStoredEnvelope(source, 1, ADMISSION_BYTES, INSPECTION_BYTES);
  if (envelope.kind !== "object") return envelope;
  const value = envelope.value;
  if (Object.keys(value).sort().join() !== "listings,schemaVersion" || value.schemaVersion !== 1 || !Array.isArray(value.listings)) return { kind: "corrupt" };
  if (value.listings.length > BROUGHT_LISTINGS_LIMIT) return { kind: "corrupt" };
  const listings: BroughtListing[] = [];
  const ids = new Set<string>();
  for (const item of value.listings) {
    const listing = decodeListing(item);
    if (listing === undefined || ids.has(listing.id)) return { kind: "corrupt" };
    ids.add(listing.id);
    listings.push(listing);
  }
  return { kind: "valid", listings: Object.freeze(listings) };
}

export function encodeBroughtListings(listings: readonly BroughtListing[]): string {
  return JSON.stringify({ schemaVersion: 1, listings });
}

function failureOf(error: unknown): "quota" | "denied" {
  return isRecord(error) && error.name === "QuotaExceededError" ? "quota" : "denied";
}

function randomId(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return `bl_${[...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function createBroughtListingsStore(options: {
  readonly storageProvider?: () => BroughtStorage;
  readonly now?: () => Date;
  readonly newId?: () => string;
  /** Defaults to `navigator.locks`. Without it (old browsers, tests), changes run directly. */
  readonly locks?: BroughtLocks | null;
} = {}): BroughtListingsStore {
  const storageProvider = options.storageProvider ?? (() => window.localStorage);
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? randomId;
  const locks = options.locks !== undefined
    ? options.locks
    : (globalThis as { navigator?: { locks?: BroughtLocks } }).navigator?.locks ?? null;

  /**
   * Read, change and write as one step across tabs: without the lock, a tab paused
   * between its read and its write would overwrite what another tab saved meanwhile.
   */
  function exclusive<T>(change: () => T): Promise<T> {
    if (locks === null) {
      try {
        return Promise.resolve(change());
      } catch (error) {
        return Promise.reject(error);
      }
    }
    return locks.request(BROUGHT_LISTINGS_LOCK, change);
  }
  let snapshot: BroughtSnapshot = SERVER_SNAPSHOT;
  const listeners = new Set<() => void>();

  function publish(next: BroughtSnapshot) {
    snapshot = Object.freeze(next);
    for (const listener of listeners) listener();
  }

  function hydrate(): BroughtSnapshot {
    const date = now();
    const reference = Object.freeze({ year: date.getFullYear(), month: date.getMonth() + 1 });
    let source: string | null;
    try {
      source = storageProvider().getItem(BROUGHT_LISTINGS_KEY);
    } catch (error) {
      publish({ listings: snapshot.listings, status: "session", failure: failureOf(error), reference });
      return snapshot;
    }
    const decoded = decodeBroughtListings(source);
    if (decoded.kind === "valid") publish({ listings: decoded.listings, status: "saved", reference });
    else publish({ listings: Object.freeze([]), status: decoded.kind, reference });
    return snapshot;
  }

  /**
   * Another tab may have written since our last hydration. Every change starts from
   * what is stored now, so two tabs adding at the same time both keep their listing.
   */
  function latest(): readonly BroughtListing[] | undefined {
    if (snapshot.status !== "saved") return snapshot.listings;
    let source: string | null;
    try {
      source = storageProvider().getItem(BROUGHT_LISTINGS_KEY);
    } catch {
      return snapshot.listings;
    }
    const decoded = decodeBroughtListings(source);
    if (decoded.kind === "valid") return decoded.listings;
    publish({ ...snapshot, listings: Object.freeze([]), status: decoded.kind });
    return undefined;
  }

  function write(listings: readonly BroughtListing[]): void {
    const frozen = Object.freeze([...listings]);
    if (snapshot.status === "saved") {
      try {
        if (frozen.length === 0) storageProvider().removeItem(BROUGHT_LISTINGS_KEY);
        else storageProvider().setItem(BROUGHT_LISTINGS_KEY, encodeBroughtListings(frozen));
      } catch (error) {
        publish({ ...snapshot, listings: frozen, status: "session", failure: failureOf(error) });
        return;
      }
      publish({ ...snapshot, listings: frozen, status: "saved" });
      return;
    }
    publish({ ...snapshot, listings: frozen });
  }

  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => SERVER_SNAPSHOT,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    hydrate,
    add(input) {
      return exclusive((): AddResult => {
      if (snapshot.status === "corrupt" || snapshot.status === "unhydrated") return { ok: false, reason: "locked" };
      const text = input.text;
      if (text.trim() === "" || text.length > LISTING_TEXT_MAX_LENGTH) return { ok: false, reason: "invalid" };
      const current = latest();
      if (current === undefined) return { ok: false, reason: "locked" };
      if (current.some((listing) => listing.text.trim() === text.trim())) {
        if (current !== snapshot.listings) publish({ ...snapshot, listings: current });
        return { ok: false, reason: "duplicate" };
      }
      if (current.length >= BROUGHT_LISTINGS_LIMIT) {
        if (current !== snapshot.listings) publish({ ...snapshot, listings: current });
        return { ok: false, reason: "full" };
      }
      const sourceUrl = input.sourceUrl?.trim().slice(0, SOURCE_URL_MAX_LENGTH);
      const listing: BroughtListing = Object.freeze({
        id: newId(),
        addedAt: now().toISOString(),
        text,
        ...(sourceUrl ? { sourceUrl } : {}),
        corrections: sanitizeCorrections(input.corrections ?? {}) ?? Object.freeze({}),
      });
      write([...current, listing]);
      return { ok: true, id: listing.id };
      });
    },
    remove(id) {
      return exclusive(() => {
      const current = latest();
      if (current === undefined) return false;
      if (!current.some((listing) => listing.id === id)) {
        if (current !== snapshot.listings) publish({ ...snapshot, listings: current });
        return false;
      }
      write(current.filter((listing) => listing.id !== id));
      return true;
      });
    },
    updateCorrections(id, corrections) {
      return exclusive(() => {
      const clean = sanitizeCorrections(corrections);
      if (clean === undefined) return false;
      const current = latest();
      if (current === undefined) return false;
      if (!current.some((listing) => listing.id === id)) {
        if (current !== snapshot.listings) publish({ ...snapshot, listings: current });
        return false;
      }
      write(current.map((listing) => listing.id === id ? Object.freeze({ ...listing, corrections: clean }) : listing));
      return true;
      });
    },
    reset() {
      if (snapshot.status !== "corrupt") return false;
      try {
        storageProvider().removeItem(BROUGHT_LISTINGS_KEY);
      } catch (error) {
        publish({ ...snapshot, listings: Object.freeze([]), status: "session", failure: failureOf(error) });
        return true;
      }
      publish({ ...snapshot, listings: Object.freeze([]), status: "saved" });
      return true;
    },
    reconcileStorageEvent(event) {
      if (snapshot.status !== "saved" && snapshot.status !== "unhydrated") return;
      if (event.key === null || event.key === BROUGHT_LISTINGS_KEY) hydrate();
    },
  };
}

/** Text for the copy button and the analysed-on line. */
export function sameListingText(left: string, right: string): boolean {
  return left.trim() === right.trim();
}
