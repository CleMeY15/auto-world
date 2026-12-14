import type { Publication } from "./reader.ts";
import { isListingId } from "./listing-id.ts";

export const maxFavorites = 12;
export const favoritesPrefix = "autofindex.catalogue.favoris.v1.";
export const selectionKey = (scope: string) => favoritesPrefix + scope + ".selection";
export function validScope(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/u.test(value);
}
export function favoriteIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= maxFavorites
    && value.every(isListingId) && new Set(value).size === value.length;
}

export function sharedComparisonIds(raw: unknown): string[] | null {
  // Three 20-digit listing IDs and two commas.
  if (typeof raw !== "string" || raw.length > 62) return null;
  const ids = raw.split(",");
  return ids.length >= 2 && ids.length <= 3 && favoriteIds(ids) ? ids : null;
}

export type FavoriteRow =
  | { status: "available"; detailUrl?: string | null; label: string; price: string; year: number | null }
  | { status: "missing" | "failed" };

export type ComparedFavorite = {
  id: string;
  label: string;
  detailUrl?: string | null;
  sourceUrl: string | null;
  observedAt: string;
  dateKind: Publication["dateKind"];
  priceMinor: number | null;
  priceLabel: string;
  year: number | null;
  km: number | null;
  fuel: string | null;
};

export function comparedFavorite(item: Publication, priceLabel: string): ComparedFavorite {
  return {
    id: item.id, label: item.label, detailUrl: item.parking?.detailUrl,
    sourceUrl: item.parking ? item.parking.detailUrl : item.sourceUrl ?? null,
    observedAt: item.observedAt, dateKind: item.dateKind,
    priceMinor: item.price, priceLabel, year: item.year, km: item.km, fuel: item.features.fuel ?? null,
  };
}
