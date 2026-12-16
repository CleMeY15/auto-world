import { formatEuroCents } from "./price.ts";

type PricePoint = { observed_at: string; price_eur: number | null };
export type PriceHistory = {
  first_seen: string;
  last_seen: string;
  truncated: boolean;
  points: PricePoint[];
};

// Compare UTC timestamps without losing the reader's sub-millisecond precision.
// Date.parse alone accepts e.g. 30 February and rolls it into March.
function instant(value: unknown) {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(?:Z|\+00:00)$/u.exec(value);
  if (!match) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== match[1]) return null;
  return match[1] + (match[2] ?? "").padEnd(6, "0");
}

function record(value: unknown, size: number): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length === size;
}

export function isPriceHistory(value: unknown): value is PriceHistory {
  if (!record(value, 4) || !Array.isArray(value.points) || value.points.length > 50
    || typeof value.truncated !== "boolean" || (value.truncated && value.points.length !== 50)) return false;
  const first = instant(value.first_seen);
  const last = instant(value.last_seen);
  if (!first || !last || first > last) return false;
  let previousTime = "";
  let previousPrice: number | null | undefined;
  for (const point of value.points) {
    if (!record(point, 2)) return false;
    const time = instant(point.observed_at);
    const price = point.price_eur;
    if (!time || time < first || time > last || time <= previousTime || price === previousPrice
      || (price !== null && (typeof price !== "number" || !Number.isSafeInteger(price) || price <= 0))) return false;
    previousTime = time;
    previousPrice = price;
  }
  return true;
}

export function observedPrice(euros: number | null) {
  return euros === null ? "Prix non renseigné" : formatEuroCents(BigInt(euros) * 100n);
}

export function historySummary({ points }: PriceHistory, formatDate: (timestamp: string) => string) {
  const first = points[0];
  if (!first) return "Aucun changement de prix relevé par AutoFindex.";
  const date = formatDate(first.observed_at);
  if (points.length === 1) return (first.price_eur === null ? "Prix non renseigné" : "Prix inchangé") + " depuis le " + date;
  const last = points.at(-1)!;
  if (first.price_eur === null || last.price_eur === null) return "Variation totale inconnue";
  const delta = last.price_eur - first.price_eur;
  if (delta === 0) return "Retour au prix du " + date;
  return (delta < 0 ? "Baisse" : "Hausse") + " de " + observedPrice(Math.abs(delta)) + " depuis le " + date;
}
