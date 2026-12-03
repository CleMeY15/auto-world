import { pageWindow, windowQuery } from "./window.ts";
import { sortLabels } from "./filters.ts";

export const searchPrefix = "autofindex.catalogue.recherches.v1.";
export const maxSearches = 8;
export const maxNameLength = 40;
export type SavedSearch = { name: string; criteria: string };

export function appliedSearch(params: URLSearchParams): SavedSearch | null {
  const query: Record<string, string> = Object.create(null);
  for (const [key, value] of params) {
    if (key === "q" && /[\u202a-\u202e\u2066-\u2069]/u.test(value)) return null;
    if (Object.hasOwn(query, key)) return null;
    query[key] = value;
  }
  const window = pageWindow(query);
  if (!window) return null;
  const criteria = windowQuery({ ...window, limit: 20, after: undefined }).toString();
  if (!criteria) return null;
  const label = [window.brand, window.model, window.q, window.fuel].filter(Boolean).join(" · ")
    || (window.sort ? sortLabels[window.sort] : "Ma recherche");
  const name = label.replace(/[\p{Cc}\p{Cf}]/gu, "").slice(0, maxNameLength).toWellFormed().trim();
  return { name: name || "Ma recherche", criteria };
}

export function validName(name: unknown): name is string {
  return typeof name === "string" && name.length > 0 && name.length <= maxNameLength
    && name === name.trim() && !/[\p{Cc}\p{Cf}]/u.test(name);
}

export function readSearches(storage: Storage, scope: string): SavedSearch[] {
  const raw = storage.getItem(searchPrefix + scope);
  if (raw === null) return [];
  // Eight searches, including fully percent-encoded Unicode criteria.
  if (raw.length > 96_000) throw new Error("invalid_searches");
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows) || rows.length > maxSearches) throw new Error("invalid_searches");
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || Object.keys(row).length !== 2 || !validName(row.name) || typeof row.criteria !== "string"
      || appliedSearch(new URLSearchParams(row.criteria))?.criteria !== row.criteria || seen.has(row.criteria)) {
      throw new Error("invalid_searches");
    }
    seen.add(row.criteria);
  }
  return rows;
}
