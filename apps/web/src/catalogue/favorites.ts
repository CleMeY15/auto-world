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
  | { status: "available"; label: string; price: string; year: number | null }
  | { status: "missing" | "failed" };

export type ComparedFavorite = {
  id: string;
  label: string;
  priceMinor: number | null;
  priceLabel: string;
  year: number | null;
  km: number | null;
  fuel: string | null;
  sourceUrl: string;
  observedAt: string;
  dateKind: "source_capture" | "file_export";
};
