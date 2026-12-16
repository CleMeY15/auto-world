import { isListingId, isParkingId } from "./listing-id.ts";
import { isPriceHistory } from "./price-history.ts";
export { isListingId } from "./listing-id.ts";
import { countryCountLimit, countryName, isCountry, type CountryCount } from "./countries.ts";
import http from "node:http";
import { leboncoinCatalogueEnabled, privateCatalogEnabled } from "./mode.ts";
import { optionKeys, type CatalogSort, type FilterOptions, type OptionKey } from "./filters.ts";
import { isTaxonomyLabel, isBrandLabel, isFilterLabel, validCursor, windowQuery, type PageWindow } from "./window.ts";
export { maxQueryLength, nextWindow, pageWindow, previousWindow, windowPath, type PageWindow } from "./window.ts";

export interface Publication {
  parking?: {
    priceHistoryEnabled?: boolean;
    facts: [string, string][];
    dates: [string, string][];
    location: string;
    seller: string | null;
    sponsored: boolean;
    oldPrice: number | null;
    detailUrl: string | null;
  };
  id: string;
  label: string;
  sourceUrl?: string;
  observedAt: string;
  dateKind: "source_capture" | "file_export";
  year: number | null;
  price: number | null;
  km: number | null;
  photos: readonly string[];
  features: Readonly<Partial<Record<OptionKey, string>>>;
  doors: number | null;
  seats: number | null;
  firstOwner: boolean | null;
  inspectionValid: boolean | null;
  serviceBook: boolean | null;
}
const readerSocket = "/run/aw-private-catalog/reader.sock";
const maxResponseBytes = 8 * 1024 * 1024;
const photoPrefix = "https://img.leboncoin.fr/api/v1/lbcpb1/images/";
const hashPhoto = /^(?:[0-9a-f]{2}\/){3}[0-9a-f]{40}\.jpg$/u;
const prefixedPhoto = /^gh\/(?:[0-9a-f]{2}\/){2}gh[0-9a-f]{38}\.jpg$/u;
const uuidPhoto = /^(?:[0-9a-f]{2}\/){3}[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;
function isPhotoReference(value: unknown): value is string {
  if (typeof value !== "string" || !value.startsWith(photoPrefix) || /\s/u.test(value)) return false;
  const [path, query, extra] = value.slice(photoPrefix.length).split("?");
  if (!path || extra !== undefined || (query !== undefined && !/^rule=[A-Za-z0-9_-]{1,100}$/u.test(query))) return false;
  return hashPhoto.test(path) || prefixedPhoto.test(path) || uuidPhoto.test(path);
}
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function numberOrNull(value: unknown): value is number | null {
  return value === null || typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function labelOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string" && value.length > 0 && value.length <= 100;
}
function featureLabels(row: Record<string, unknown>) {
  const features: Partial<Record<OptionKey, string>> = {};
  for (const key of optionKeys) {
    const value = row[key];
    if (value == null) continue;
    if (!isFilterLabel(value)) throw new Error("catalog_feature_invalid");
    features[key] = value;
  }
  return features;
}
function countOrNull(value: unknown) {
  if (value == null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 9) throw new Error("catalog_feature_invalid");
  return value;
}
function flagOrNull(value: unknown) {
  if (value == null) return null;
  if (typeof value !== "boolean") throw new Error("catalog_feature_invalid");
  return value;
}
function parkingDetailUrl(value: unknown, id: string): string | null {
  const prefix = "https://www.leparking.fr/voiture-occasion-detail/";
  if (typeof value !== "string" || !value.startsWith(prefix) || /\.\.|%2e|[?#\\\s]/iu.test(value)) return null;
  const segments = value.slice(prefix.length).split("/");
  if (segments.pop() !== id + ".html" || !segments.length) return null;
  try {
    return segments.every(segment => segment !== "." && /^[\p{L}\p{M}\p{N}._~!$&'()*+,=:@%;-]+$/u.test(segment) &&
      !/[/\\?#%\p{C}\p{Z}]/u.test(decodeURIComponent(segment).replaceAll(" ", ""))) ? value : null;
  } catch {
    return null;
  }
}

export function parkingPublication(row: unknown): Publication {
  if (!object(row) || !isParkingId(row.source_listing_id)
      || typeof row.observed_at !== "string" || !Number.isFinite(Date.parse(row.observed_at))
      || !numberOrNull(row.price_amount_minor) || !numberOrNull(row.old_price_minor)
      || !numberOrNull(row.year) || !numberOrNull(row.mileage_km)
      || !Array.isArray(row.images) || row.images.length > 200) throw new Error("parking_publication_invalid");
  function label(value: unknown) {
    return typeof value === "string" && value.trim() ? value.trim() : null;
  }
  const photos = row.images.filter((url): url is string => typeof url === "string"
    && /^https:\/\/(?:cloud|img)\.leparking\.fr\/[A-Za-z0-9_./%~-]+$/u.test(url) && !/\.\.|%2e/iu.test(url));
  const detailUrl = parkingDetailUrl(row.detail_url, row.source_listing_id.slice(3));
  const country = isCountry(row.country) ? countryName(row.country) : "Pays non précisé";
  const region = label(row.region) === "-" ? null : label(row.region);
  const facts: [string, string][] = [];
  for (const [heading, value] of Object.entries({ Marque: row.brand, Modèle: row.model, Version: row.version,
    Énergie: row.fuel, "Boîte de vitesses": row.gearbox, Couleur: row.color, Catégorie: row.body,
    Motorisation: row.engine, Pays: country, Région: region,
    "Code postal": row.postal_code, "Type de vendeur": row.seller_type,
    "Site du vendeur": row.seller_site })) {
    const text = label(value);
    if (text) facts.push([heading, text]);
  }
  const dates: [string, string][] = [];
  for (const [heading, value] of Object.entries({ "Première observation": row.first_seen, "Date de publication": row.published_on })) {
    if (typeof value === "string" && Number.isFinite(Date.parse(value))) dates.push([heading, value]);
  }
  const features: Publication["features"] = Object.fromEntries(optionKeys.flatMap(key => label(row[key]) ? [[key, label(row[key])]] : []));
  return { id: row.source_listing_id, label: label(row.title) || [row.brand,row.model,row.version].map(label).filter(Boolean).join(" ") || "Annonce Le Parking",
    observedAt: row.observed_at, dateKind: "source_capture", year: row.year,
    km: row.mileage_km, price: row.price_amount_minor, photos, features, doors: null, seats: null,
    firstOwner: null, inspectionValid: null, serviceBook: null,
    parking: { facts, dates, location: [row.postal_code, region, country].map(label).filter(Boolean).join(" · "), seller: label(row.seller_site), sponsored: row.sponsored === true, oldPrice: row.old_price_minor, detailUrl } };
}
export function readPublication(value: unknown): Publication {
  if (!object(value) || !isListingId(value.source_listing_id)
    || isParkingId(value.source_listing_id) || value.source_label !== "Leboncoin"
    || value.source_url !== `https://www.leboncoin.fr/ad/voitures/${value.source_listing_id}`
    || typeof value.observed_at !== "string" || !Number.isFinite(Date.parse(value.observed_at))
    || (value.observed_at_kind !== undefined && value.observed_at_kind !== "source_capture" && value.observed_at_kind !== "file_export")
    || !labelOrNull(value.brand) || !labelOrNull(value.model)
    || !numberOrNull(value.price_amount_minor) || value.price_currency !== (value.price_amount_minor === null ? null : "EUR")
    || !numberOrNull(value.year) || !numberOrNull(value.mileage_km)
    || !Array.isArray(value.images) || value.images.length > 200
    || !value.images.every(isPhotoReference)) {
    throw new Error("catalog_publication_invalid");
  }
  return { id: value.source_listing_id, label: [value.brand, value.model].filter(Boolean).join(" ") || `Annonce ${value.source_listing_id}`,
    sourceUrl: value.source_url, observedAt: value.observed_at, dateKind: value.observed_at_kind ?? "source_capture",
    year: value.year, price: value.price_amount_minor,
    km: value.mileage_km, photos: value.images, features: featureLabels(value),
    doors: countOrNull(value.doors), seats: countOrNull(value.seats), firstOwner: flagOrNull(value.firstOwner),
    inspectionValid: flagOrNull(value.inspectionValid), serviceBook: flagOrNull(value.serviceBook) };
}
let presence: { expires: number; result: Promise<boolean> } | undefined;

export async function parkingPresent() {
  if (!privateCatalogEnabled()) return false;
  const now = Date.now();
  if (presence && now < presence.expires) return presence.result;
  const result = fetchReader("/internal/leparking/presence", 150)
    .then(payload => object(payload) && payload.present === true)
    .catch(error => {
      if (presence?.result === result) presence = undefined;
      throw error;
    });
  presence = { result, expires: now + 30_000 };
  return result;
}

async function fetchReader(path: string, timeout = 6000, signal?: AbortSignal) {
  if (!privateCatalogEnabled()) throw new Error("catalog_disabled");
  const response = await new Promise<http.IncomingMessage>((resolve, reject) => {
    http.get({
      socketPath: readerSocket,
      path,
      headers: { Host: "localhost", Accept: "application/json" },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout),
    }, resolve).once("error", reject);
  });
  try {
    if (response.statusCode === 404) return undefined;
    if (response.statusCode !== 200 || !/^application\/json(?:;|$)/iu.test(response.headers["content-type"] ?? "")) {
      throw new Error("catalog_read_failed");
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response) {
      size += chunk.length;
      if (size > maxResponseBytes) throw new Error("catalog_response_too_large");
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } finally {
    response.destroy();
  }
}
function cursorForLastItem(item: Publication, order: CatalogSort) {
  if (order === "default") return item.id;
  const [field] = order.split("-");
  let value: number | bigint | null;
  if (field === "observed") {
    // Date.parse retains milliseconds; the reader's key also includes the remaining microseconds.
    const fraction = /\.([0-9]+)/u.exec(item.observedAt)?.[1] ?? "";
    value = BigInt(Date.parse(item.observedAt)) * 1000n + BigInt(fraction.padEnd(6, "0").slice(3, 6));
  } else {
    value = field === "km" ? item.km : field === "price" ? item.price : item.year;
  }
  return [order, value ?? "x", item.id].join("~");
}
export async function fetchList(window: PageWindow) {
  if (!window.source && !leboncoinCatalogueEnabled()) window = { ...window, source: "leparking" };
  const query = windowQuery(window);
  query.set("limit", String(window.limit));
  query.delete("source");
  const page = await fetchReader(`/internal/${window.source ?? "catalog"}?${query}`);
  if (!object(page) || page.dataset !== (window.source ? "autoworld/leparking" : "autoworld/leboncoin") || !Array.isArray(page.items) || page.items.length > window.limit
    || !Array.isArray(page.brands) || (!window.source && page.brands.length > 256) || !page.brands.every(window.source ? isTaxonomyLabel : isBrandLabel)) {
    throw new Error("catalog_page_invalid");
  }
  const countries: CountryCount[] = [];
  if (window.source) {
    if (!Array.isArray(page.countries) || page.countries.length > countryCountLimit) throw new Error("catalog_countries_invalid");
    for (const entry of page.countries) {
      if (!object(entry) || !isCountry(entry.country) || typeof entry.total !== "number" ||
          !Number.isSafeInteger(entry.total) || entry.total <= 0) throw new Error("catalog_countries_invalid");
      countries.push({ country: entry.country, total: entry.total });
    }
  }
  const brands = page.brands;
  const modelMap = page.modelsByBrand;
  const options = page.filterOptions;
  if (!object(modelMap) || (!window.source && Object.keys(modelMap).length !== page.brands.length) || !object(options)
    || !Object.entries(modelMap).every(([brand, values]) => brands.includes(brand) && (window.source ? Array.isArray(values) && values.every(isTaxonomyLabel) : validChoices(values, false)))
    || !optionKeys.every(key => validChoices(options[key], Boolean(window.source)))) throw new Error("catalog_filters_invalid");
  const items = page.items.map(window.source ? parkingPublication : readPublication);
  const order = window.sort ?? "default";
  const ids = new Set<string>();
  let previous = window.after ?? "";
  for (const item of items) {
    if (ids.has(item.id) || (order === "default" && item.id <= previous)) throw new Error("catalog_page_order_invalid");
    ids.add(item.id);
    previous = item.id;
  }
  const last = items.at(-1);
  if (page.next_cursor !== null && (!last || !validCursor(page.next_cursor, order) || page.next_cursor !== cursorForLastItem(last, order))) {
    throw new Error("catalog_cursor_invalid");
  }
  return { countries, dataset: page.dataset, items, next: page.next_cursor, brands: page.brands,
    modelsByBrand: modelMap as Readonly<Record<string, readonly string[]>>, filterOptions: options as FilterOptions };
}
function validChoices(values: unknown, parking: boolean): values is string[] {
  return Array.isArray(values) && (parking || values.length <= 256) && values.every(isFilterLabel) && new Set(values).size === values.length;
}
export async function fetchDetail(id: string) {
  if (!isListingId(id)) throw new Error("catalog_id_invalid");
  if (!isParkingId(id) && !leboncoinCatalogueEnabled()) return null;
  const payload = await fetchReader(`/internal/${isParkingId(id) ? "leparking" : "catalog"}/${id}`);
  if (payload === undefined) return null;
  const item = isParkingId(id) ? parkingPublication(payload) : readPublication(payload);
  if (item.id !== id) throw new Error("catalog_id_mismatch");
  if (item.parking && priceHistoryEnabled()) item.parking.priceHistoryEnabled = true;
  return item;
}

export function priceHistoryEnabled() {
  return process.env.AUTOFIND_PRICE_HISTORY === "1";
}

export async function fetchPriceHistory(id: string, signal: AbortSignal) {
  if (!priceHistoryEnabled() || !isParkingId(id)) throw new Error("invalid_history_request");
  const payload = await fetchReader(`/internal/leparking/${id}/historique`, 1500, signal);
  if (payload === undefined) return null;
  if (!isPriceHistory(payload)) throw new Error("invalid_price_history");
  return payload;
}

export async function parkingPreview(window: PageWindow, models: boolean, signal?: AbortSignal) {
  const query = windowQuery(window);
  query.delete("source");
  const payload = await fetchReader(`/internal/leparking/${models ? "models" : "count"}?${query}`, 1500, signal);
  if (object(payload)) {
    if (models && Array.isArray(payload.models) && payload.models.every(isTaxonomyLabel)) return { models: payload.models };
    if (!models && typeof payload.count === "number" && Number.isInteger(payload.count)
      && payload.count >= 0 && payload.count <= 10000 && typeof payload.capped === "boolean"
      && (!payload.capped || payload.count === 10000)) return { count: payload.count, capped: payload.capped };
  }
  throw new Error("invalid_parking_preview");
}
