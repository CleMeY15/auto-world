const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Format exact EUR cents without a floating-point division. */
export function formatEuroCents(cents: bigint): string {
  const fraction = cents % 100n;
  return integer.format(cents / 100n) + (fraction ? "," + fraction.toString().padStart(2, "0") : "") + "\u00a0€";
}
