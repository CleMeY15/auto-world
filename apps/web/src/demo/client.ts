import type {
  DemoCatalogResponseV2,
  DemoSearchQueryV1,
  DemoSearchQueryV2,
  DemoSearchQueryV3,
  DemoSearchResponseV1,
  DemoSearchResponseV2,
} from "@auto-world/demo-search-contract";
import type { ListingId } from "@auto-world/vehicle-schema";
import { demoPath } from "./demo-path.ts";
import {
  encodeListingPathSegment,
  parseDemoCatalogHttpOutcomeV2,
  parseDemoHttpOutcome,
  parseDemoHttpOutcomeV2,
  parseDemoHttpOutcomeV3,
  type DemoHttpErrorCode,
} from "./protocol.ts";

export type DemoClientErrorCode = DemoHttpErrorCode | "offline" | "invalid_response";
export type DemoClientOutcome =
  | { readonly ok: true; readonly requestId: string; readonly data: DemoSearchResponseV1 }
  | { readonly ok: false; readonly code: DemoClientErrorCode };
export interface DemoClient {
  search(query: DemoSearchQueryV1, options?: { readonly signal?: AbortSignal }): Promise<DemoClientOutcome>;
  listing(listingId: ListingId, options?: { readonly signal?: AbortSignal }): Promise<DemoClientOutcome>;
}

type DemoClientFailure = { readonly ok: false; readonly code: DemoClientErrorCode };
type DemoReadSuccessV2 = { readonly ok: true; readonly requestId: string; readonly data: DemoSearchResponseV2 };
export type DemoClientOutcomeV2 = DemoReadSuccessV2 | DemoClientFailure;
type ReceivedSearchOutcomeV2 = (DemoReadSuccessV2 & { readonly receivedAt: string }) | DemoClientFailure;
export type DemoCatalogClientOutcomeV2 =
  | { readonly ok: true; readonly requestId: string; readonly data: DemoCatalogResponseV2 }
  | { readonly ok: false; readonly code: DemoClientErrorCode };
export interface DemoClientV2<SearchOutcome extends DemoClientOutcomeV2 = DemoClientOutcomeV2> {
  catalog(options?: { readonly signal?: AbortSignal }): Promise<DemoCatalogClientOutcomeV2>;
  search(query: DemoSearchQueryV2 | DemoSearchQueryV3, options?: { readonly signal?: AbortSignal }): Promise<SearchOutcome>;
  listing(listingId: ListingId, options?: { readonly signal?: AbortSignal }): Promise<DemoClientOutcomeV2>;
}

export function createDemoClient(options: { readonly fetchImpl?: typeof fetch; readonly clock?: () => Date } = {}): DemoClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const clock = options.clock ?? (() => new Date());
  const request = async (url: string, init: RequestInit, listingId?: ListingId): Promise<DemoClientOutcome> => {
    try {
      const response = await fetchImpl(demoPath(url), { ...init, cache: "no-store", redirect: "error" });
      const text = await response.text();
      const parsed = parseDemoHttpOutcome(text, response.status, clock().toISOString(), listingId);
      if (parsed === undefined) return { ok: false, code: "invalid_response" };
      return parsed.ok ? parsed : { ok: false, code: parsed.code };
    } catch (error) {
      if (init.signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) return { ok: false, code: "cancelled" };
      return { ok: false, code: "offline" };
    }
  };
  const client: DemoClient = {
    search(query: DemoSearchQueryV1, callOptions: { readonly signal?: AbortSignal } = {}) {
      return request("/api/demo/search", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(query), signal: callOptions.signal });
    },
    listing(listingId: ListingId, callOptions: { readonly signal?: AbortSignal } = {}) {
      const segment = encodeListingPathSegment(listingId);
      if (segment === undefined) return Promise.resolve({ ok: false as const, code: "invalid_request" as const });
      return request(`/api/demo/listings/${segment}`, { method: "GET", signal: callOptions.signal }, listingId);
    },
  };
  return Object.freeze(client);
}

export function createDemoClientV2(options: { readonly fetchImpl?: typeof fetch; readonly clock?: () => Date } = {}): DemoClientV2<ReceivedSearchOutcomeV2> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const clock = options.clock ?? (() => new Date());
  const request = async (url: string, init: RequestInit, kind: "catalog" | "search-v2" | "search-v3" | "detail", listingId?: ListingId): Promise<DemoClientOutcomeV2 | DemoCatalogClientOutcomeV2> => {
    try {
      const readStartedAtMs = kind === "search-v2" || kind === "search-v3" ? clock().getTime() : undefined;
      const response = await fetchImpl(demoPath(url), { ...init, cache: "no-store", redirect: "error" });
      const text = await response.text();
      if (kind === "catalog") {
        const parsed = parseDemoCatalogHttpOutcomeV2(text, response.status);
        return parsed?.ok ? parsed : { ok: false, code: parsed?.code ?? "invalid_response" };
      }
      const receivedAt = clock().toISOString();
      const parsed = kind === "search-v3"
        ? parseDemoHttpOutcomeV3(text, response.status, receivedAt, readStartedAtMs)
        : parseDemoHttpOutcomeV2(text, response.status, receivedAt, listingId, readStartedAtMs);
      if (parsed === undefined) return { ok: false, code: "invalid_response" };
      if (!parsed.ok) return { ok: false, code: parsed.code };
      return kind === "detail" ? parsed : Object.freeze({ ...parsed, receivedAt });
    } catch (error) {
      if (init.signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) return { ok: false, code: "cancelled" };
      return { ok: false, code: "offline" };
    }
  };
  return Object.freeze({
    catalog(callOptions: { readonly signal?: AbortSignal } = {}) {
      return request("/api/demo/v2/catalog", { method: "GET", signal: callOptions.signal }, "catalog") as Promise<DemoCatalogClientOutcomeV2>;
    },
    search(query: DemoSearchQueryV2 | DemoSearchQueryV3, callOptions: { readonly signal?: AbortSignal } = {}) {
      const v3 = query.schemaVersion === 3;
      return request(v3 ? "/api/demo/v3/search" : "/api/demo/v2/search", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(query), signal: callOptions.signal }, v3 ? "search-v3" : "search-v2") as Promise<ReceivedSearchOutcomeV2>;
    },
    listing(listingId: ListingId, callOptions: { readonly signal?: AbortSignal } = {}) {
      const segment = encodeListingPathSegment(listingId);
      if (segment === undefined) return Promise.resolve({ ok: false as const, code: "invalid_request" as const });
      return request(`/api/demo/v2/listings/${segment}`, { method: "GET", signal: callOptions.signal }, "detail", listingId) as Promise<DemoClientOutcomeV2>;
    },
  } satisfies DemoClientV2<ReceivedSearchOutcomeV2>);
}

export interface SavedDetailResult { readonly listingId: ListingId; readonly outcome: DemoClientOutcome }

const maxConcurrentSavedReads = 4;

export async function loadSavedDetails(client: DemoClient, listingIds: readonly ListingId[], options: { readonly signal?: AbortSignal; readonly onItem?: (item: SavedDetailResult, index: number) => void } = {}): Promise<readonly SavedDetailResult[]> {
  const results = new Array<SavedDetailResult>(listingIds.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < listingIds.length && !options.signal?.aborted) {
      const index = next;
      next += 1;
      const listingId = listingIds[index];
      if (listingId === undefined) continue;
      const outcome = await client.listing(listingId, { signal: options.signal });
      if (options.signal?.aborted) return;
      const item = Object.freeze({ listingId, outcome });
      results[index] = item;
      options.onItem?.(item, index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(maxConcurrentSavedReads, listingIds.length) }, worker));
  return Object.freeze(results.filter((item): item is SavedDetailResult => item !== undefined));
}

export interface SavedDetailResultV2 { readonly listingId: ListingId; readonly outcome: DemoClientOutcomeV2 }

type ListingReaderV2 = Pick<DemoClientV2, "listing">;

// Initial reads and per-card retries on the Saved screen share these slots.
export function createSavedDetailReader(client: ListingReaderV2): ListingReaderV2 {
  let active = 0;
  const waiting = new Set<() => void>();
  return {
    listing(id, options = {}) {
      const { signal } = options;
      return new Promise<DemoClientOutcomeV2>((resolve, reject) => {
        function cancel() {
          waiting.delete(start);
          resolve({ ok: false, code: "cancelled" });
        }
        async function start() {
          waiting.delete(start);
          signal?.removeEventListener("abort", cancel);
          active += 1;
          try {
            resolve(await client.listing(id, options));
          } catch (error) {
            reject(error);
          } finally {
            active -= 1;
            waiting.values().next().value?.();
          }
        }
        if (signal?.aborted) cancel();
        else if (active < maxConcurrentSavedReads) void start();
        else {
          waiting.add(start);
          signal?.addEventListener("abort", cancel, { once: true });
        }
      });
    },
  };
}

export async function loadSavedDetailsV2(client: ListingReaderV2, listingIds: readonly ListingId[], options: { readonly signal?: AbortSignal; readonly onItem?: (item: SavedDetailResultV2, index: number) => void } = {}): Promise<readonly SavedDetailResultV2[]> {
  const results = new Array<SavedDetailResultV2>(listingIds.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < listingIds.length && !options.signal?.aborted) {
      const index = next;
      next += 1;
      const listingId = listingIds[index];
      if (listingId === undefined) continue;
      const outcome = await client.listing(listingId, { signal: options.signal });
      if (options.signal?.aborted) return;
      const item = Object.freeze({ listingId, outcome });
      results[index] = item;
      options.onItem?.(item, index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(maxConcurrentSavedReads, listingIds.length) }, worker));
  return Object.freeze(results.filter((item): item is SavedDetailResultV2 => item !== undefined));
}

export type SearchPageAppendResult =
  | { readonly ok: true; readonly data: DemoSearchResponseV1 }
  | { readonly ok: false; readonly code: "changed_snapshot" | "changed_state" | "duplicate_result" | "inconsistent_page" | "projection_overflow" };

export function appendSearchPage(current: DemoSearchResponseV1, page: DemoSearchResponseV1): SearchPageAppendResult {
  if (current.nextCursor === undefined) return { ok: false, code: "inconsistent_page" };
  if (current.fixtureVersion !== page.fixtureVersion || current.dataAsOf !== page.dataAsOf) return { ok: false, code: "changed_snapshot" };
  if (current.state !== page.state && page.state !== "stale") return { ok: false, code: "changed_state" };
  if (current.state === "complete" && page.state === "complete" && current.totalCount !== page.totalCount) return { ok: false, code: "changed_snapshot" };
  const listings = new Set(current.results.map((item) => item.listingId));
  const evidence = new Set(current.results.flatMap((item) => item.evidence.map((entry) => entry.evidenceId)));
  for (const item of page.results) {
    if (listings.has(item.listingId) || item.evidence.some((entry) => evidence.has(entry.evidenceId))) return { ok: false, code: "duplicate_result" };
    listings.add(item.listingId);
    for (const entry of item.evidence) evidence.add(entry.evidenceId);
  }
  const results = [...current.results, ...page.results];
  if (results.length > 10_000 || (page.nextCursor !== undefined && results.length >= 10_000)) return { ok: false, code: "projection_overflow" };
  if (page.state === "complete" && ((page.nextCursor === undefined && page.totalCount !== results.length) || (page.nextCursor !== undefined && page.totalCount <= results.length))) return { ok: false, code: "inconsistent_page" };
  const common = { schemaVersion: 1 as const, dataMode: "synthetic" as const, fixtureVersion: page.fixtureVersion, dataAsOf: page.dataAsOf, results, ...(page.nextCursor === undefined ? {} : { nextCursor: page.nextCursor }) };
  const data: DemoSearchResponseV1 = page.state === "complete" ? { ...common, state: "complete", totalCount: page.totalCount } : page.state === "partial" ? { ...common, state: "partial", reason: "projection_incomplete" } : { ...common, state: "stale", reason: "projection_stale" };
  return { ok: true, data };
}

export type SearchPageAppendResultV2 =
  | { readonly ok: true; readonly data: DemoSearchResponseV2 }
  | { readonly ok: false; readonly code: "changed_snapshot" | "changed_state" | "duplicate_result" | "inconsistent_page" | "projection_overflow" };

function sameRelease(left: DemoSearchResponseV2["taxonomyRelease"], right: DemoSearchResponseV2["taxonomyRelease"]): boolean {
  return left.catalogId === right.catalogId && left.releaseId === right.releaseId && left.revision === right.revision;
}

export function appendSearchPageV2(
  current: DemoSearchResponseV2,
  page: DemoSearchResponseV2,
  knownTotal: number | undefined = current.state === "complete" ? current.totalCount : undefined,
): SearchPageAppendResultV2 {
  if (current.nextCursor === undefined) return { ok: false, code: "inconsistent_page" };
  if (current.fixtureVersion !== page.fixtureVersion || current.dataAsOf !== page.dataAsOf || !sameRelease(current.taxonomyRelease, page.taxonomyRelease)) return { ok: false, code: "changed_snapshot" };
  if (current.state !== page.state && page.state !== "stale") return { ok: false, code: "changed_state" };
  if (current.state === "complete" && page.state === "complete" && current.totalCount !== page.totalCount) return { ok: false, code: "changed_snapshot" };
  const listings = new Set(current.results.map((item) => item.listingId));
  const evidence = new Set(current.results.flatMap((item) => [...item.evidence.map((entry) => entry.evidenceId), ...item.descriptionEvidence.map((entry) => entry.evidenceId)]));
  for (const item of page.results) {
    const itemEvidence = [...item.evidence.map((entry) => entry.evidenceId), ...item.descriptionEvidence.map((entry) => entry.evidenceId)];
    if (listings.has(item.listingId) || itemEvidence.some((evidenceId) => evidence.has(evidenceId))) return { ok: false, code: "duplicate_result" };
    listings.add(item.listingId);
    for (const evidenceId of itemEvidence) evidence.add(evidenceId);
  }
  const results = [...current.results, ...page.results];
  if (results.length > 10_000 || (page.nextCursor !== undefined && results.length >= 10_000)) return { ok: false, code: "projection_overflow" };
  const total = page.state === "complete" ? page.totalCount : knownTotal;
  if (total !== undefined && (page.nextCursor === undefined ? results.length !== total : results.length >= total)) {
    return { ok: false, code: "inconsistent_page" };
  }
  const common = { schemaVersion: 2 as const, dataMode: "synthetic" as const, fixtureVersion: page.fixtureVersion, taxonomyRelease: page.taxonomyRelease, dataAsOf: page.dataAsOf, results, ...(page.nextCursor === undefined ? {} : { nextCursor: page.nextCursor }) };
  const data: DemoSearchResponseV2 = page.state === "complete" ? { ...common, state: "complete", totalCount: page.totalCount } : page.state === "partial" ? { ...common, state: "partial", reason: "projection_incomplete" } : { ...common, state: "stale", reason: "projection_stale" };
  return { ok: true, data };
}

export interface SearchPageToken { readonly generation: number; readonly cursor?: string }
export interface SearchPaginationSnapshot { readonly generation: number; readonly data?: DemoSearchResponseV1 }
export type SearchPageAcceptance = SearchPageAppendResult | { readonly ok: false; readonly code: "late_page" };
export interface SearchPagination {
  beginSearch(): SearchPageToken;
  acceptFirst(token: SearchPageToken, page: DemoSearchResponseV1): SearchPageAcceptance;
  beginNext(): SearchPageToken | undefined;
  acceptNext(token: SearchPageToken, page: DemoSearchResponseV1): SearchPageAcceptance;
  getSnapshot(): SearchPaginationSnapshot;
}

export function createSearchPagination(): SearchPagination {
  let generation = 0;
  let data: DemoSearchResponseV1 | undefined;
  let snapshot: SearchPaginationSnapshot = Object.freeze({ generation });
  const update = (next: DemoSearchResponseV1 | undefined): void => {
    data = next;
    snapshot = Object.freeze({ generation, ...(data === undefined ? {} : { data }) });
  };
  return Object.freeze({
    beginSearch() { generation += 1; update(undefined); return Object.freeze({ generation }); },
    acceptFirst(token, page) {
      if (token.generation !== generation || token.cursor !== undefined || data !== undefined) return { ok: false, code: "late_page" };
      update(page);
      return { ok: true, data: page };
    },
    beginNext() {
      const cursor = data?.nextCursor;
      return cursor === undefined ? undefined : Object.freeze({ generation, cursor });
    },
    acceptNext(token, page) {
      if (token.generation !== generation || token.cursor === undefined || data?.nextCursor !== token.cursor) return { ok: false, code: "late_page" };
      const accepted = appendSearchPage(data, page);
      if (accepted.ok) update(accepted.data);
      return accepted;
    },
    getSnapshot: () => snapshot,
  } satisfies SearchPagination);
}

export interface SearchPaginationSnapshotV2 {
  readonly generation: number;
  readonly data?: DemoSearchResponseV2;
  readonly cursorRejected?: true;
}
export type SearchPageAcceptanceV2 = SearchPageAppendResultV2 | { readonly ok: false; readonly code: "late_page" };
export interface SearchPaginationV2 {
  beginSearch(): SearchPageToken;
  acceptFirst(token: SearchPageToken, page: DemoSearchResponseV2): SearchPageAcceptanceV2;
  beginNext(): SearchPageToken | undefined;
  rejectNext(token: SearchPageToken): void;
  acceptNext(token: SearchPageToken, page: DemoSearchResponseV2): SearchPageAcceptanceV2;
  getSnapshot(): SearchPaginationSnapshotV2;
}

export function createSearchPaginationV2(): SearchPaginationV2 {
  let generation = 0;
  // A stale page hides the count, but the same snapshot must still end at its previously accepted total.
  let knownTotal: number | undefined;
  let data: DemoSearchResponseV2 | undefined;
  let snapshot: SearchPaginationSnapshotV2 = Object.freeze({ generation });
  const update = (next: DemoSearchResponseV2 | undefined): void => {
    data = next;
    snapshot = Object.freeze({ generation, ...(data === undefined ? {} : { data }) });
  };
  return Object.freeze({
    beginSearch() {
      generation += 1;
      knownTotal = undefined;
      update(undefined);
      return Object.freeze({ generation });
    },
    acceptFirst(token, page) {
      if (token.generation !== generation || token.cursor !== undefined || data !== undefined) return { ok: false, code: "late_page" };
      knownTotal = page.state === "complete" ? page.totalCount : undefined;
      update(page);
      return { ok: true, data: page };
    },
    beginNext() {
      const cursor = snapshot.cursorRejected ? undefined : data?.nextCursor;
      return cursor === undefined ? undefined : Object.freeze({ generation, cursor });
    },
    rejectNext(token) {
      if (token.generation === generation && token.cursor !== undefined && token.cursor === data?.nextCursor) {
        snapshot = Object.freeze({ ...snapshot, cursorRejected: true });
      }
    },
    acceptNext(token, page) {
      if (snapshot.cursorRejected || token.generation !== generation || token.cursor === undefined || data?.nextCursor !== token.cursor) return { ok: false, code: "late_page" };
      const accepted = appendSearchPageV2(data, page, knownTotal);
      if (accepted.ok) update(accepted.data);
      return accepted;
    },
    getSnapshot: () => snapshot,
  } satisfies SearchPaginationV2);
}
