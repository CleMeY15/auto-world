import { isListingId } from "./listing-id.ts";

export type PriceRecord = { at: string; dateKind: "source_capture" | "file_export"; cents: number | null };
export type OfferHistory = { id: string; expiresAt: string; primaryPriceVerified: boolean; truncated: boolean; records: PriceRecord[] };
export type VisibleOfferHistory = Omit<OfferHistory, "expiresAt"> & { validForMs: number };
const maxLifetime = 2_000_000_000;

function fields(value: unknown, keys: string[]): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.keys(value).length === keys.length
    && keys.every(key => Object.hasOwn(value, key));
}

function utc(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/u.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 23) === value.slice(0, 23);
}

function records(value: unknown, truncated: unknown, now?: number): PriceRecord[] {
  if (typeof truncated !== "boolean" || !Array.isArray(value) || value.length > 50
    || (truncated && value.length !== 50)) throw new Error("invalid_offer_history");
  let previous = "";
  return value.map((row: unknown): PriceRecord => {
    if (!fields(row, ["at", "dateKind", "cents"]) || !utc(row.at) || (now !== undefined && Date.parse(row.at) > now)
      || (previous && row.at > previous) || (row.dateKind !== "file_export" && row.dateKind !== "source_capture")
      || !(row.cents === null || typeof row.cents === "number" && Number.isSafeInteger(row.cents) && row.cents >= 0)) {
      throw new Error("invalid_price_record");
    }
    previous = row.at;
    return { at: row.at, dateKind: row.dateKind, cents: row.cents };
  });
}

// The trusted web server alone checks civil time and converts the reader deadline.
export function readOfferHistory(value: unknown, id: string, now = Date.now()): OfferHistory {
  if (!fields(value, ["id", "expiresAt", "primaryPriceVerified", "truncated", "records"]) || typeof value.primaryPriceVerified !== "boolean"
    || !isListingId(id) || value.id !== id
    || !utc(value.expiresAt) || Date.parse(value.expiresAt) <= now || typeof value.truncated !== "boolean") {
    throw new Error("invalid_offer_history");
  }
  return { id, expiresAt: value.expiresAt, primaryPriceVerified: value.primaryPriceVerified,
    truncated: value.truncated, records: records(value.records, value.truncated, now) };
}
export function historyForClient(history: OfferHistory, now = Date.now()): VisibleOfferHistory {
  const validForMs = Math.min(maxLifetime, Math.floor(Date.parse(history.expiresAt) - now));
  if (!Number.isSafeInteger(validForMs) || validForMs <= 0) throw new Error("expired_offer_history");
  return { id: history.id, validForMs, primaryPriceVerified: history.primaryPriceVerified, truncated: history.truncated, records: history.records };
}
export function readVisibleOfferHistory(value: unknown, id: string): VisibleOfferHistory {
  if (!fields(value, ["id", "validForMs", "primaryPriceVerified", "truncated", "records"]) || typeof value.primaryPriceVerified !== "boolean"
    || !isListingId(id) || value.id !== id
    || typeof value.validForMs !== "number" || !Number.isSafeInteger(value.validForMs)
    || value.validForMs <= 0 || value.validForMs > maxLifetime || typeof value.truncated !== "boolean") {
    throw new Error("invalid_offer_history");
  }
  return { id, validForMs: value.validForMs, primaryPriceVerified: value.primaryPriceVerified,
    truncated: value.truncated, records: records(value.records, value.truncated) };
}
