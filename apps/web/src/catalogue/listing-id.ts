const numericId = /^[1-9][0-9]{0,19}$/u;
export function isParkingId(value: unknown): value is string {
  return typeof value === "string" && /^lp-[A-Z0-9]{8}$/u.test(value);
}
export function isListingId(value: unknown): value is string {
  return typeof value === "string" && (numericId.test(value) || isParkingId(value));
}
// The authenticated gateway admits only positive decimal detail paths.
export function documentId(id: string) {
  return isParkingId(id) ? String(1 + parseInt(id.slice(3), 36)) : id;
}
export function parkingId(decimal: unknown) {
  if (typeof decimal !== "string" || !numericId.test(decimal) || Number(decimal) > 36 ** 8) return null;
  return "lp-" + (Number(decimal) - 1).toString(36).toUpperCase().padStart(8, "0");
}

export function listingReference(id: string) {
  return isParkingId(id) ? "Le Parking · N° " + id.slice(3) : "N° " + id;
}
