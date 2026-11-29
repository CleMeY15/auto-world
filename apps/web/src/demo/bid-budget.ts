// USD and EUR amounts are expressed in their respective minor units.
export const lot = {
  version: "USD-01 · v1",
  stepCents: 10_000n,
  commissionPercent: 5n,
  euroCentsPerDollar: 90n,
} as const;

export const fields = ["budget", "transport", "insurance", "importation", "registration"] as const;
export type AmountField = typeof fields[number];
export type Amounts = Record<AmountField, string>;

export const example: Amounts = {
  budget: "10000", transport: "300", insurance: "50", importation: "150", registration: "50",
};

export function formatMoney(cents: bigint, currency: "EUR" | "USD") {
  const whole = (cents / 100n).toLocaleString("fr-FR");
  const fraction = cents % 100n;
  return whole + (fraction ? "," + String(fraction).padStart(2, "0") : "") + " " + currency;
}

function parseCents(input: string) {
  const value = input.trim();
  if (!/^\d{1,12}(?:[.,]\d{1,2})?$/u.test(value)) return undefined;
  const [whole, fraction = ""] = value.split(/[.,]/u);
  return BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, "0"));
}

function quote(steps: bigint, fees: bigint) {
  const bid = steps * lot.stepCents;
  // Round half up in USD first, then convert the subtotal once, half up in EUR.
  const commission = (bid * lot.commissionPercent + 50n) / 100n;
  const subtotal = bid + commission;
  const converted = (subtotal * lot.euroCentsPerDollar + 50n) / 100n;
  return { bid, commission, subtotal, converted, total: converted + fees };
}

export function calculateBudget(input: Amounts) {
  const errors: Partial<Record<AmountField, string>> = {};
  let budget = 0n;
  let fees = 0n;
  for (const field of fields) {
    const cents = parseCents(input[field]);
    if (cents === undefined) {
      errors[field] = input[field].trim() ? "Utilisez 1 à 12 chiffres et au plus 2 décimales." : "Montant à renseigner.";
    } else if (field === "budget") {
      budget = cents;
    } else {
      fees += cents;
    }
  }
  if (Object.keys(errors).length) return { kind: "invalid", errors } as const;
  const first = quote(1n, fees);
  if (first.total > budget) return { kind: "insufficient", first } as const;
  // With this fixture, one increment plus commission converts to exactly 9,450 EUR cents.
  // Every multiple therefore costs an exact multiple of that first increment.
  const steps = (budget - fees) / (first.total - fees);
  return { kind: "ready", fees, current: quote(steps, fees), next: quote(steps + 1n, fees) } as const;
}
