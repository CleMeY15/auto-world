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
  readonly ignoredSuggestions?: readonly string[];
}

export type BroughtStorageStatus = "unhydrated" | "saved" | "session" | "corrupt" | "future";

export interface BroughtSnapshot {
  readonly listings: readonly BroughtListing[];
  readonly status: BroughtStorageStatus;
  /** Why the browser refused the last write, when it did. */
  readonly failure?: "quota" | "denied" | "lock";
  /** Month used for age rules when the stored listings are analysed again. Set on hydration. */
  readonly reference?: ReferenceMonth;
}

export interface BroughtStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
/** The subset of the Web Locks API the store needs; shared by every tab of the origin. */
export interface BroughtLocks { request<T>(name: string, callback: () => T | Promise<T>): Promise<T> }
export const BROUGHT_LISTINGS_LOCK = "auto-world.analyser.comparison";
export interface BroughtStorageEvent { readonly key: string | null }

export type AddResult = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly reason: "full" | "duplicate" | "locked" | "invalid" | "unsaved" };

export type RemoveResult = "saved" | "session" | "missing" | "corrupt" | "failed";

export interface BroughtListingsStore {
  getSnapshot(): BroughtSnapshot;
  getServerSnapshot(): BroughtSnapshot;
  subscribe(listener: () => void): () => void;
  hydrate(): BroughtSnapshot;
  add(input: { readonly text: string; readonly sourceUrl?: string; readonly corrections?: CorrectionInputs; readonly ignoredSuggestions?: readonly string[] }): Promise<AddResult>;
  remove(id: string): Promise<RemoveResult>;
  updateCorrections(id: string, patch: CorrectionPatch): Promise<boolean>;
  ignoreSuggestion(id: string, suggestionId: string): Promise<boolean>;
  reset(): Promise<boolean>;
  reconcileStorageEvent(event: BroughtStorageEvent): void;
}

export type CorrectionPatch = Partial<Record<ListingFieldName, CorrectionInput | undefined>>;

const FIELD_NAMES = new Set<string>(LISTING_FIELDS);
const SUGGESTION_ID = /^([a-zA-Z]+):[0-9]{1,6}:[0-9]{1,6}$/u;
const MAX_IGNORED = LISTING_FIELDS.length * 3;

function validSuggestionId(value: unknown): value is string {
  return typeof value === "string" && FIELD_NAMES.has(SUGGESTION_ID.exec(value)?.[1] ?? "");
}

function decodeIgnored(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_IGNORED || !value.every(validSuggestionId)) return undefined;
  return Object.freeze([...new Set<string>(value)]);
}

const SERVER_SNAPSHOT: BroughtSnapshot = Object.freeze({ listings: Object.freeze([]), status: "unhydrated" });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decodeCorrection(value: unknown): CorrectionInput | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value).sort().join();
  if (keys === "suggestionId,text" && value.text === "" && validSuggestionId(value.suggestionId)) {
    return Object.freeze({ text: "", suggestionId: value.suggestionId });
  }
  if (keys !== "text" && keys !== "option,text") return undefined;
  if (typeof value.text !== "string" || value.text.length > 40) return undefined;
  if (value.option !== undefined && (typeof value.option !== "string" || value.option.length > 64)) return undefined;
  return Object.freeze(value.option === undefined ? { text: value.text } : { text: value.text, option: value.option });
}

export function sanitizeCorrections(value: unknown): CorrectionInputs | undefined {
  if (!isRecord(value)) return undefined;
  const output: Partial<Record<ListingFieldName, CorrectionInput>> = {};
  for (const key of Object.keys(value)) {
    if (!FIELD_NAMES.has(key)) return undefined;
    const correction = decodeCorrection(value[key]);
    if (correction === undefined) return undefined;
    output[key as ListingFieldName] = correction;
  }
  return Object.freeze(output);
}

function decodeListing(value: unknown, version: 1 | 2): BroughtListing | undefined {
  if (!isRecord(value)) return undefined;
  const keys = Object.keys(value);
  if (!keys.every((key) => ["addedAt", "corrections", "id", "sourceUrl", "text", ...(version === 2 ? ["ignoredSuggestions"] : [])].includes(key))) return undefined;
  if (typeof value.id !== "string" || !ID.test(value.id)) return undefined;
  if (typeof value.addedAt !== "string" || !ISO.test(value.addedAt) || Number.isNaN(Date.parse(value.addedAt))) return undefined;
  if (typeof value.text !== "string" || value.text.trim() === "" || value.text.length > LISTING_TEXT_MAX_LENGTH) return undefined;
  if (value.sourceUrl !== undefined && (typeof value.sourceUrl !== "string" || value.sourceUrl.length > SOURCE_URL_MAX_LENGTH)) return undefined;
  const corrections = sanitizeCorrections(value.corrections);
  if (corrections === undefined || (version === 1 && Object.values(corrections).some((item) => item?.suggestionId))) return undefined;
  const ignored = value.ignoredSuggestions === undefined ? undefined : decodeIgnored(value.ignoredSuggestions);
  if (value.ignoredSuggestions !== undefined && ignored === undefined) return undefined;
  return Object.freeze({
    id: value.id,
    addedAt: value.addedAt,
    text: value.text,
    ...(value.sourceUrl === undefined ? {} : { sourceUrl: value.sourceUrl }),
    corrections,
    ...(ignored === undefined ? {} : { ignoredSuggestions: ignored }),
  });
}

type Decoded = { readonly kind: "valid"; readonly listings: readonly BroughtListing[] } | { readonly kind: "corrupt" } | { readonly kind: "future" };

export function decodeBroughtListings(source: string | null): Decoded {
  if (source === null) return { kind: "valid", listings: Object.freeze([]) };
  const envelope = readStoredEnvelope(source, 2, ADMISSION_BYTES, INSPECTION_BYTES);
  if (envelope.kind !== "object") return envelope;
  const value = envelope.value;
  if (Object.keys(value).sort().join() !== "listings,schemaVersion" || (value.schemaVersion !== 1 && value.schemaVersion !== 2) || !Array.isArray(value.listings)) return { kind: "corrupt" };
  if (value.listings.length > BROUGHT_LISTINGS_LIMIT) return { kind: "corrupt" };
  const listings: BroughtListing[] = [];
  const ids = new Set<string>();
  for (const item of value.listings) {
    const listing = decodeListing(item, value.schemaVersion);
    if (listing === undefined || ids.has(listing.id)) return { kind: "corrupt" };
    ids.add(listing.id);
    listings.push(listing);
  }
  return { kind: "valid", listings: Object.freeze(listings) };
}

export function encodeBroughtListings(listings: readonly BroughtListing[]): string {
  const extended = listings.some((listing) => listing.ignoredSuggestions !== undefined
    || Object.values(listing.corrections).some((input) => input?.suggestionId !== undefined));
  return JSON.stringify({ schemaVersion: extended ? 2 : 1, listings });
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

  // Legacy browsers without Web Locks still get synchronous read/modify/write in
  // one tab. They cannot serialize that sequence across multiple tabs.
  async function exclusive<T>(failure: T, change: () => T): Promise<T> {
    function mutate(): T {
      try {
        return change();
      } catch (error) {
        publish({ ...snapshot, failure: failureOf(error) });
        return failure;
      }
    }
    try {
      return locks === null ? mutate() : await locks.request(BROUGHT_LISTINGS_LOCK, mutate);
    } catch {
      publish({ ...snapshot, failure: "lock" });
      return failure;
    }
  }

  let snapshot: BroughtSnapshot = SERVER_SNAPSHOT;
  const listeners = new Set<() => void>();

  function publish(next: BroughtSnapshot) {
    snapshot = Object.freeze(next);
    for (const listener of listeners) {
      // A subscriber is outside the storage transaction.
      try { listener(); } catch { /* Continue notifying the other subscribers. */ }
    }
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
    const decoded = decodeBroughtListings(storageProvider().getItem(BROUGHT_LISTINGS_KEY));
    if (decoded.kind === "valid") return decoded.listings;
    publish({ ...snapshot, listings: Object.freeze([]), status: decoded.kind });
    return undefined;
  }

  function write(listings: readonly BroughtListing[], keepInSession = false): boolean {
    const frozen = Object.freeze([...listings]);
    if (snapshot.status === "saved") {
      try {
        if (frozen.length === 0) storageProvider().removeItem(BROUGHT_LISTINGS_KEY);
        else storageProvider().setItem(BROUGHT_LISTINGS_KEY, encodeBroughtListings(frozen));
      } catch (error) {
        if (keepInSession) publish({ ...snapshot, listings: frozen, status: "session", failure: failureOf(error) });
        else publish({ ...snapshot, failure: failureOf(error) });
        return false;
      }
      publish({ status: "saved", listings: frozen, ...(snapshot.reference ? { reference: snapshot.reference } : {}) });
      return true;
    }
    publish({ ...snapshot, listings: frozen });
    return true;
  }

  function update(id: string, change: (listing: BroughtListing) => BroughtListing | undefined): boolean {
    const current = latest();
    if (current === undefined) return false;
    const listing = current.find((item) => item.id === id);
    if (!listing) {
      if (current !== snapshot.listings) publish({ ...snapshot, listings: current });
      return false;
    }
    const next = change(listing);
    return next === undefined ? false : write(current.map((item) => item === listing ? Object.freeze(next) : item), true);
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
      return exclusive<AddResult>({ ok: false, reason: "unsaved" }, () => {
        if (snapshot.status === "corrupt" || snapshot.status === "unhydrated") return { ok: false, reason: "locked" };
        const text = input.text;
        if (text.trim() === "" || text.length > LISTING_TEXT_MAX_LENGTH) return { ok: false, reason: "invalid" };
        const current = latest();
        if (current === undefined) return { ok: false, reason: "locked" };
        if (current.some((listing) => sameListingText(listing.text, text))) {
          if (current !== snapshot.listings) publish({ ...snapshot, listings: current });
          return { ok: false, reason: "duplicate" };
        }
        if (current.length >= BROUGHT_LISTINGS_LIMIT) {
          if (current !== snapshot.listings) publish({ ...snapshot, listings: current });
          return { ok: false, reason: "full" };
        }
        const corrections = sanitizeCorrections(input.corrections ?? {});
        const ignored = decodeIgnored(input.ignoredSuggestions ?? []);
        if (corrections === undefined || ignored === undefined) return { ok: false, reason: "invalid" };
        const sourceUrl = input.sourceUrl?.trim().slice(0, SOURCE_URL_MAX_LENGTH);
        const listing: BroughtListing = Object.freeze({
          id: newId(),
          addedAt: now().toISOString(),
          text,
          ...(sourceUrl ? { sourceUrl } : {}),
          corrections,
          ...(ignored.length > 0 ? { ignoredSuggestions: ignored } : {}),
        });
        return write([...current, listing], true) ? { ok: true, id: listing.id } : { ok: false, reason: "unsaved" };
      });
    },
    remove(id) {
      return exclusive<RemoveResult>("failed", () => {
        const current = latest();
        if (snapshot.status === "corrupt") return "corrupt";
        if (current === undefined) return "failed";
        const remaining = current.filter((listing) => listing.id !== id);
        if (remaining.length === current.length) {
          if (current !== snapshot.listings) publish({ ...snapshot, listings: current });
          return "missing";
        }
        if (!write(remaining)) return "failed";
        return snapshot.status === "saved" ? "saved" : "session";
      });
    },
    updateCorrections(id, patch) {
      return exclusive(false, () => update(id, (listing) => {
        const corrections: CorrectionPatch = { ...listing.corrections };
        for (const [field, input] of Object.entries(patch)) {
          if (!FIELD_NAMES.has(field)) return undefined;
          const name = field as ListingFieldName;
          if (input === undefined) delete corrections[name];
          else {
            const decoded = decodeCorrection(input);
            if (!decoded || (decoded.suggestionId && !decoded.suggestionId.startsWith(`${name}:`))) return undefined;
            corrections[name] = decoded;
          }
        }
        return { ...listing, corrections: Object.freeze(corrections) as CorrectionInputs };
      }));
    },
    ignoreSuggestion(id, suggestionId) {
      return exclusive(false, () => update(id, (listing) => {
        if (!validSuggestionId(suggestionId)) return undefined;
        const ignoredSuggestions = decodeIgnored([...(listing.ignoredSuggestions ?? []).filter((item) => item !== suggestionId), suggestionId]);
        return ignoredSuggestions === undefined ? undefined : { ...listing, ignoredSuggestions };
      }));
    },
    reset() {
      return exclusive(false, () => {
        if (snapshot.status !== "corrupt") return false;
        // Recheck after acquiring the lock: another tab may already have reset it.
        const decoded = decodeBroughtListings(storageProvider().getItem(BROUGHT_LISTINGS_KEY));
        if (decoded.kind !== "corrupt") {
          hydrate();
          return false;
        }
        storageProvider().removeItem(BROUGHT_LISTINGS_KEY);
        publish({ listings: Object.freeze([]), status: "saved", ...(snapshot.reference ? { reference: snapshot.reference } : {}) });
        return true;
      });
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
