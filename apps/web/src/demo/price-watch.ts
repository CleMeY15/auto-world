import type { DemoEvidence, DemoPriceValue, DemoResultV2 } from "@auto-world/demo-search-contract";

import { priceFractionDigits } from "./observation-history.ts";

type PriceObservation = Extract<DemoEvidence, { field: "price" }>;

export interface PriceWatch {
  readonly threshold: DemoPriceValue;
  readonly start: PriceObservation;
}

export function editableThreshold(value: DemoPriceValue) {
  const digits = priceFractionDigits(value.currency);
  const amount = String(value.amountMinor).padStart(digits + 1, "0");
  return digits ? amount.slice(0, -digits) + "," + amount.slice(-digits) : amount;
}

export function parseWatchThreshold(input: string, currency: DemoPriceValue["currency"]): DemoPriceValue | undefined {
  const match = /^(\d{1,16})(?:[.,](\d+))?$/u.exec(input.trim());
  if (!match) return undefined;
  const fraction = match[2] ?? "";
  const digits = priceFractionDigits(currency);
  if (fraction.length > digits) return undefined;
  const minor = Number(match[1] + fraction.padEnd(digits, "0"));
  return Number.isSafeInteger(minor) && minor > 0 ? { currency, amountMinor: minor } : undefined;
}

// The public parser orders evidence by UTC instant. Equal-time contradictory values
// cannot establish either endpoint, even if the projection selected one of them.
function comparableInstants(result: DemoResultV2, activationId?: string) {
  const instants: (PriceObservation | undefined)[] = [];
  let time: string | undefined;
  for (const item of result.evidence) {
    if (item.field !== "price") continue;
    if (item.observedAt !== time) {
      instants.push(item);
      time = item.observedAt;
    } else {
      const previous = instants.at(-1);
      if (previous?.value.currency === item.value.currency && previous.value.amountMinor === item.value.amountMinor) {
        // Keep the activation observation if this read still contains it.
        if (previous.evidenceId !== activationId) instants[instants.length - 1] = item;
      } else {
        instants[instants.length - 1] = undefined;
      }
    }
  }
  return instants;
}

export function readWatchPrices(result: DemoResultV2 | undefined, watch?: PriceWatch) {
  const instants = result?.availability === "active" ? comparableInstants(result, watch?.start.evidenceId) : [];
  const latest = instants.at(-1);
  let crossing: { previous: PriceObservation; current: PriceObservation } | undefined;
  if (latest && watch && latest.value.currency === watch.threshold.currency) {
    // Both endpoints must still be supported by this read. Do not bridge a
    // partial history with a cached observation after a failed or changed read.
    let previous: PriceObservation | undefined;
    for (const current of instants) {
      if (previous && current && previous.observedAt >= watch.start.observedAt &&
        (previous.observedAt !== watch.start.observedAt ||
          (previous.evidenceId === watch.start.evidenceId && previous.value.amountMinor === watch.start.value.amountMinor)) &&
        current.value.currency === watch.threshold.currency && previous.value.currency === watch.threshold.currency &&
        previous.value.amountMinor >= watch.threshold.amountMinor && current.value.amountMinor < watch.threshold.amountMinor) {
        crossing = { previous, current };
      }
      previous = current;
    }
  }
  return { latest, crossing };
}
