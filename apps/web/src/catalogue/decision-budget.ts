/** ADR-0040: EUR cents only. No conversion, fiscal rules or persisted draft. */
export const estimatePosts = [
  { id: "seller", label: "Frais vendeur" },
  { id: "transport", label: "Transport et assurance de transit" },
  { id: "customs", label: "Douane" },
  { id: "vat", label: "TVA" },
  { id: "compliance", label: "Conformité" },
  { id: "registration", label: "Immatriculation et taxes associées" },
] as const;
export type EstimateId = typeof estimatePosts[number]["id"];
export type BudgetDraft = Record<EstimateId, string>;
export const maxEstimateCents = 999999999n; // 9 999 999,99 EUR per optional estimate.
export const maxEstimateLength = 10;
export type Amount = { kind: "unknown" } | { kind: "invalid" } | { kind: "estimated"; cents: bigint };
export function emptyBudget(): BudgetDraft {
  return { seller: "", transport: "", customs: "", vat: "", compliance: "", registration: "" };
}
export function parseEstimate(raw: string): Amount {
  if (raw === "") return { kind: "unknown" };
  // Deliberately no exponent, sign, grouping, whitespace or silent rounding.
  if (raw.length > maxEstimateLength || !/^\d{1,7}(?:[.,]\d{1,2})?$/u.test(raw)) return { kind: "invalid" };
  const [whole = "", fraction = ""] = raw.split(/[.,]/u);
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return cents <= maxEstimateCents ? { kind: "estimated", cents } : { kind: "invalid" };
}
export function publishedCents(price: number | null): bigint | null {
  return price !== null && Number.isSafeInteger(price) && price >= 0 ? BigInt(price) : null;
}
export function budgetSummary(price: number | null, draft: BudgetDraft) {
  const published = publishedCents(price);
  const amounts = estimatePosts.map(post => parseEstimate(draft[post.id]));
  const estimated = amounts.filter(amount => amount.kind === "estimated");
  const invalid = amounts.filter(amount => amount.kind === "invalid").length;
  return {
    published,
    // An invalid edit immediately removes the whole estimated subtotal, never reuses a previous value.
    estimated: invalid || !estimated.length ? null : estimated.reduce((sum, amount) => sum + amount.cents, 0n),
    estimatedCount: estimated.length,
    unknownCount: amounts.filter(amount => amount.kind === "unknown").length + (published === null ? 1 : 0),
    invalidCount: invalid,
  };
}
const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
export function formatBudgetEuros(cents: bigint): string {
  const fraction = cents % 100n;
  return integer.format(cents / 100n) + (fraction ? "," + fraction.toString().padStart(2, "0") : "") + "\u00a0€";
}
export function budgetIdentity(id: string, price: number | null, scope: string | null): string {
  return JSON.stringify([id, price, scope]);
}
