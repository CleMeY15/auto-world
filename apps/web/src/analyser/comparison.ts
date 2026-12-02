import type { ListingAnalysisV1, ListingFieldName } from "@auto-world/listing-parser";

export type BroughtComparisonRowId = "make" | "model" | "registration" | "mileage" | "price" | "fuel" | "gearbox" | "power" | "body" | "location" | "checks";
export type BroughtComparisonStatus = "same" | "different" | "incomplete" | "incompatible" | "insufficient";

export interface BroughtComparisonRow {
  readonly id: BroughtComparisonRowId;
  readonly status: BroughtComparisonStatus;
}

export const COMPARISON_ROWS: readonly BroughtComparisonRowId[] = ["make", "model", "registration", "mileage", "price", "fuel", "gearbox", "power", "body", "location", "checks"];

/** Identity of a value for comparison; undefined when the listing does not declare it. */
export function comparisonKey(analysis: ListingAnalysisV1, row: BroughtComparisonRowId): string | undefined {
  const { fields } = analysis;
  switch (row) {
    case "make": return fields.make?.value.makeId;
    case "model": return fields.model?.value.modelId;
    case "registration": {
      const value = fields.registration?.value;
      return value === undefined ? undefined : `${value.year}-${value.month ?? ""}`;
    }
    case "mileage": return fields.mileage === undefined ? undefined : String(fields.mileage.value.km);
    case "price": return fields.price === undefined ? undefined : `${fields.price.value.currency}:${fields.price.value.amountMinor}`;
    case "fuel": return fields.fuel?.value;
    case "gearbox": return fields.gearbox?.value;
    case "power": return fields.power === undefined ? undefined : String(fields.power.value.kw);
    case "body": return fields.body?.value;
    case "location": {
      const parts = [fields.country?.value, fields.postalCode?.value].filter((part) => part !== undefined);
      return parts.length === 0 ? undefined : parts.join(" ");
    }
    case "checks": return String(analysis.checks.length);
    default: return undefined;
  }
}

export function comparisonRow(analyses: readonly ListingAnalysisV1[], row: BroughtComparisonRowId): BroughtComparisonRow {
  if (analyses.length < 2) return { id: row, status: "insufficient" };
  const keys = analyses.map((analysis) => comparisonKey(analysis, row));
  if (keys.some((key) => key === undefined)) return { id: row, status: "incomplete" };
  if (row === "price") {
    const currencies = new Set(analyses.map((analysis) => analysis.fields.price!.value.currency));
    if (currencies.size > 1) return { id: row, status: "incompatible" };
  }
  return { id: row, status: new Set(keys).size === 1 ? "same" : "different" };
}

export function comparisonRows(analyses: readonly ListingAnalysisV1[]): readonly BroughtComparisonRow[] {
  return COMPARISON_ROWS.map((row) => comparisonRow(analyses, row));
}

/** Fields shown in a row, for the row heading. */
export const ROW_FIELDS: Readonly<Record<Exclude<BroughtComparisonRowId, "checks" | "location">, ListingFieldName>> = {
  make: "make",
  model: "model",
  registration: "registration",
  mileage: "mileage",
  price: "price",
  fuel: "fuel",
  gearbox: "gearbox",
  power: "power",
  body: "body",
};
