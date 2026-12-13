import codes from "./countries.json" with { type: "json" };

const countries = new Set(codes);
export const countryCountLimit = countries.size;
const labels = new Intl.DisplayNames("fr", { type: "region" });

export function isCountry(code: unknown): code is string {
  return typeof code === "string" && countries.has(code);
}
export function countryName(code: string) {
  return labels.of(code) ?? code;
}
export interface CountryCount {
  country: string;
  total: number;
}
