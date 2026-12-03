import type { Publication } from "../../catalogue/reader";
import { formatEuroCents } from "../../catalogue/price";

const distance = new Intl.NumberFormat("fr-FR", { style: "unit", unit: "kilometer" });
export function formatPrice({ price, dateKind }: Pick<Publication, "price" | "dateKind">) {
  if (price !== null) return formatEuroCents(BigInt(price));
  return dateKind === "file_export" ? "Prix à confirmer" : "Prix non renseigné";
}
export function formatKm(km: number) {
  return distance.format(km);
}
export function formatDate(timestamp: string) {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(new Date(timestamp));
}
