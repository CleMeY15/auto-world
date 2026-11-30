import { favoriteIds } from "./favorites";
import { appliedSearch, validName, type SavedSearch } from "./saved-searches";

export type MemberState = { format: 1; revision: number; favorites: string[]; searches: SavedSearch[]; csrf: string };
export type Command = { op: "addFavorite" | "removeFavorite"; id: string }
  | ({ op: "addSearch" } & SavedSearch) | { op: "removeSearch"; criteria: string };

export function isState(value: unknown): value is MemberState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<MemberState>;
  return Object.keys(state).length === 5 && state.format === 1 && typeof state.revision === "number"
    && Number.isSafeInteger(state.revision) && state.revision >= 0 && favoriteIds(state.favorites) && typeof state.csrf === "string" && /^[a-zA-Z0-9]{64}$/.test(state.csrf)
    && Array.isArray(state.searches) && state.searches.length <= 8 && state.searches.every(row =>
      row && Object.keys(row).length === 2 && validName(row.name) && typeof row.criteria === "string"
      && appliedSearch(new URLSearchParams(row.criteria))?.criteria === row.criteria)
    && new Set(state.searches.map(row => row.criteria)).size === state.searches.length;
}
