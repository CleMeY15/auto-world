import { countryCountLimit, isCountry } from "./countries.ts";
import { isListingId, isParkingId, documentId } from "./listing-id.ts";
import { sortLabels, type CatalogSort, flagKeys, numericFilterLimits, optionKeys, type FlagKey, type NumericFilter, type OptionKey } from "./filters.ts";

type Query = Readonly<Record<string, string | string[] | undefined>>;
const numericFilters = Object.keys(numericFilterLimits) as NumericFilter[];
const textFilters = ["model", ...optionKeys] as const;
export type PageWindow = {
  readonly source?: "leparking";
  readonly html?: 1;
  readonly after?: string;
  readonly trail?: readonly string[];
  readonly sort?: CatalogSort;
  readonly limit: number;
  readonly q?: string;
  readonly pays?: readonly string[];
  readonly brand?: string;
} & Readonly<Partial<Record<NumericFilter, number> & Record<FlagKey, 1> & Record<"model" | OptionKey, string>>>;

export function isTaxonomyLabel(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && [...value].length <= 100 && !/[\p{C}<>]/u.test(value);
}
export function isBrandLabel(value: unknown): value is string {
  return typeof value === "string" && /^[\p{L}\p{N}][\p{L}\p{N} .&-]{0,49}$/u.test(value);
}
export function isFilterLabel(value: unknown): value is string {
  return typeof value === "string" && /^[\p{L}\p{N}][\p{L}\p{N} .&!+×’'(),/-]{0,49}$/u.test(value);
}
export function isModelLabel(value: unknown): value is string {
  return isFilterLabel(value) && /^[\p{L}\p{N} .&!+-]+$/u.test(value);
}
export function validCursor(value: unknown, sort: CatalogSort): value is string {
  if (sort === "default") return isListingId(value);
  if (typeof value !== "string") return false;
  const [mode, key, id, ...extra] = value.split("~");
  return mode === sort && key !== undefined && /^(?:x|-?[0-9]{1,20})$/u.test(key)
    && isListingId(id) && !extra.length;
}
const maxPreviousPages = 8;
export function nextWindow(window: PageWindow, after: string): PageWindow {
  const starts = [...(window.trail ?? []), window.after ?? "first"];
  // A changed result set can revisit a cursor already present in the URL.
  const trail = starts.slice(starts.lastIndexOf(after) + 1).slice(-maxPreviousPages);
  return { ...window, after, trail };
}
export function previousWindow(window: PageWindow): PageWindow | null {
  const previous = window.trail?.at(-1);
  if (!previous) return null;
  return { ...window, after: previous === "first" ? undefined : previous, trail: window.trail?.slice(0, -1) };
}
export const maxQueryLength = 80;
export function queryFields(params: URLSearchParams) {
  const fields: Record<string, string | string[]> = Object.create(null);
  for (const [key, value] of params) {
    const previous = fields[key];
    if (previous === undefined) fields[key] = value;
    else if (typeof previous === "string") fields[key] = [previous, value];
    else previous.push(value);
  }
  return fields;
}
export function pageWindow(query: Query): PageWindow | null {
  const allowed = ["source", "pays", "after", "trail", "html", "sort", "limit", "q", "brand", ...textFilters, ...flagKeys, ...numericFilters];
  if (Object.keys(query).some(key => !allowed.includes(key))) return null;
  if (query.html !== undefined && query.html !== "1") return null;
  if (query.source !== undefined && query.source !== "leparking") return null;
  const pays = typeof query.pays === "string" ? [query.pays] : query.pays;
  if (pays && (!query.source || pays.length > countryCountLimit || !pays.every(isCountry) || new Set(pays).size !== pays.length)) return null;
  const after = query.after;
  const limit = query.limit ?? "20";
  const rawQuery = query.q ?? "";
  if (typeof rawQuery !== "string" || [...rawQuery].length > maxQueryLength || /\p{Cc}/u.test(rawQuery)) return null;
  const q = rawQuery.trim();
  const sort = query.sort ?? "default";
  if (typeof sort !== "string" || !Object.hasOwn(sortLabels, sort)) return null;
  const order = sort as CatalogSort;
  if (after !== undefined && (!validCursor(after, order) || isParkingId(after.split("~").at(-1)) !== Boolean(query.source))) return null;
  let trail: string[] | undefined;
  if (query.trail !== undefined) {
    if (!after || typeof query.trail !== "string" || query.trail.length > maxPreviousPages * 64) return null;
    trail = query.trail.split(",");
    if (trail.length > maxPreviousPages || new Set([...trail, after]).size !== trail.length + 1
      || !trail.every((cursor, index) => index === 0 && cursor === "first" || (validCursor(cursor, order)
        && isParkingId(cursor.split("~").at(-1)) === Boolean(query.source)))) return null;
  }
  if (typeof limit !== "string" || !/^(?:[1-9][0-9]?|100)$/u.test(limit)) return null;
  const brand = query.brand;
  if (brand !== undefined && brand !== "" && !(query.source ? isTaxonomyLabel : isBrandLabel)(brand)) return null;
  const flags: Partial<Record<FlagKey, 1>> = {};
  for (const key of flagKeys) {
    const raw = query[key];
    if (raw === undefined || raw === "") continue;
    if (raw !== "1") return null;
    flags[key] = 1;
  }
  const labels: Partial<Record<"model" | OptionKey, string>> = {};
  for (const key of textFilters) {
    const raw = query[key];
    if (raw === undefined || raw === "") continue;
    const valid = key === "model" ? (query.source ? isTaxonomyLabel : isModelLabel) : isFilterLabel;
    if (!valid(raw)) return null;
    labels[key] = raw;
  }
  if (labels.model && !brand) return null;
  const bounds: Partial<Record<NumericFilter, number>> = {};
  for (const key of numericFilters) {
    const raw = query[key];
    if (raw === undefined || raw === "") continue;
    if (typeof raw !== "string" || !/^[0-9]{1,16}$/u.test(raw)) return null;
    const value = Number(raw);
    const [min, max] = numericFilterLimits[key];
    if (value < min || value > max) return null;
    bounds[key] = value;
  }
  for (const [min, max] of [["priceMin","priceMax"], ["yearMin","yearMax"], ["kmMin","kmMax"], ["seatsMin","seatsMax"]] as const) {
    const lower = bounds[min], upper = bounds[max];
    if (lower !== undefined && upper !== undefined && lower > upper) return null;
  }
  return { after, ...(pays?.length ? { pays: [...pays].sort() } : {}), ...(query.source ? { source: query.source } : {}), ...(query.html ? { html: 1 } : {}), ...(trail ? { trail } : {}), ...(order === "default" ? {} : { sort: order }), limit: Number(limit), ...(q ? { q } : {}), ...(brand ? { brand } : {}), ...labels, ...flags, ...bounds };
}
export function windowQuery(window: PageWindow) {
  const query = new URLSearchParams();
  if (window.source) query.set("source", window.source);
  if (window.sort && window.sort !== "default") query.set("sort", window.sort);
  if (window.q) query.set("q", window.q);
  if (window.after) query.set("after", window.after);
  if (window.limit !== 20) query.set("limit", String(window.limit));
  for (const code of window.pays ?? []) query.append("pays", code);
  if (window.brand) query.set("brand", window.brand);
  for (const key of [...textFilters, ...flagKeys, ...numericFilters]) {
    if (window[key] !== undefined) query.set(key, String(window[key]));
  }
  return query;
}
export function windowPath(window: PageWindow, id?: string) {
  const query = windowQuery(window);
  if (window.html) query.set("html", "1");
  if (window.after && window.trail?.length) query.set("trail", window.trail.join(","));
  return `/catalogue${id ? `/${documentId(id)}` : ""}${query.size ? `?${query}` : ""}`;
}
