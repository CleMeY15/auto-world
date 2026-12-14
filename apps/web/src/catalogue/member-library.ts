import { favoriteIds } from "./favorites.ts";
import { isParkingId } from "./listing-id.ts";
import { appliedSearch, validName, type SavedSearch } from "./saved-searches.ts";

export type MemberState = { format: 1; revision: number; favorites: string[]; searches: SavedSearch[]; csrf: string };
export type Command = { op: "addFavorite" | "removeFavorite"; id: string }
  | ({ op: "addSearch" } & SavedSearch) | { op: "removeSearch"; criteria: string };

export function memberSearch(params: URLSearchParams) {
  if (params.get("source") !== "leparking" || /[\u202a-\u202e\u2066-\u2069]/u.test(params.get("q") ?? "")) return null;
  return appliedSearch(params, { requireFilter: true });
}

export function isState(value: unknown): value is MemberState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<MemberState>;
  return Object.keys(state).length === 5 && state.format === 1 && typeof state.revision === "number"
    && Number.isSafeInteger(state.revision) && state.revision >= 0 && favoriteIds(state.favorites) && state.favorites.every(isParkingId) && typeof state.csrf === "string" && /^[a-zA-Z0-9]{64}$/.test(state.csrf)
    && Array.isArray(state.searches) && state.searches.length <= 8 && state.searches.every(row =>
      row && Object.keys(row).length === 2 && validName(row.name) && typeof row.criteria === "string"
      && (row.criteria === "source=leparking" || memberSearch(new URLSearchParams(row.criteria))?.criteria === row.criteria))
    && new Set(state.searches.map(row => row.criteria)).size === state.searches.length;
}
