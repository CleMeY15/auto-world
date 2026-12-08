import { leboncoinCatalogueEnabled } from "./mode.ts";
import { isParkingId, isListingId, documentId } from "./listing-id.ts";

export function resultPageIds(raw: unknown, current: string, limit: number): string[] | null {
  if (typeof raw !== "string" || raw.length > 21 * limit) return null;
  const ids = raw.split(",");
  if (ids.length > limit || !ids.every(id => isListingId(id) && isParkingId(id) === isParkingId(current)) || new Set(ids).size !== ids.length || !ids.includes(current)) return null;
  return ids;
}

// Called after pageWindow validates the criteria. Preserve explicit defaults
// and parameter order in native HTML links, including before hydration.
export function resultSearch(criteria: Record<string, string | string[] | undefined>) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(criteria)) {
    if (typeof value === "string") query.set(name, value);
    else if (Array.isArray(value)) for (const entry of value) query.append(name, entry);
  }
  return query.size ? "?" + query : "";
}

// A country always names the Le Parking catalogue. Make that source visible
// to native links and to clients that save or forward the document URL.
export function countryRedirect(path: string, criteria: Record<string, string | string[] | undefined>) {
  if (criteria.pays === undefined || criteria.source === "leparking" || leboncoinCatalogueEnabled()) return null;
  return path + resultSearch({ ...criteria, source: "leparking" });
}

// The web-only parameter is appended last. Keep the original query spelling,
// including order, explicit defaults and percent escapes, on the way back.
export function resultHref(path: string, search: string, hash: string, ids?: string) {
  const criteria = search.slice(1).split("&").filter(pair => {
    return !new URLSearchParams(pair).has("parcours");
  }).join("&");
  const pairs = criteria ? [criteria] : [];
  if (/\/lp-[A-Z0-9]{8}$/u.test(path) && !new URLSearchParams(criteria).has("source")) pairs.push("source=leparking");
  if (ids) pairs.push("parcours=" + ids);
  const query = pairs.join("&");
  const document = path.replace(/\/lp-[A-Z0-9]{8}$/u, match => "/" + documentId(match.slice(1)));
  return document + (query ? "?" + query : "") + hash;
}
