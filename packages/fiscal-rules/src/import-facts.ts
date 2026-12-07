import { isCivilDate } from "./dates.js";
import type { Energy, Region, Rule } from "./index.js";
import { importSources, type ImportSourceId } from "./sources.js";

export const importPublication = "de-fr-vp/ADR-0048@2026-12-07.1";
export type ImportFact<T> =
  | { readonly value: T; readonly evidence: string; readonly observedOn: string }
  | { readonly unknown: string };
export type Expense = "not-incurred" | Quote;
export type Quote = { readonly cents: number; readonly assumptions: string };
export type PriorTax = "paid" | "untaxed" | "zero-rate" | "zero-cap" | "zero-refund";
interface Fields {
  // Confirmation du corridor complet décrit au premier paragraphe d’ADR-0048.
  corridor: "de-fr-private-m1" | "excluded" | "later-title-witness";
  firstRegistration: string;
  firstService: string;
  transfer: string; // Cession, distincte de la livraison pour les délais.
  delivery: string;
  entryFrance: string;
  application: string;
  titleDate: string;
  title: "permanent" | "ordinary-cpi-identical-final";
  shipment: string;
  ww: "absent" | "issued-taxable";
  wwDate: string;
  homeRegion: Region;
  cpiRegion: Region;
  department: string;
  vinMatches: boolean;
  seller: "private" | "professional-normal" | "professional-margin";
  pickupByBuyer: boolean;
  vatVehicle: boolean; // Cylindrée > 48 cm³ ou puissance > 7,2 kW.
  deliveryKm: number;
  invoicedPrice: { readonly amount: string; readonly currency: string };
  pricePaidEuroCents: number;
  netEuroCents: number; // Base simple documentée, hors TVA étrangère.
  foreignVatToCorrect: boolean;
  euCirculation: boolean;
  quitusRequest: string;
  conformity: "provided" | "avdt" | "rti-general" | "rti-I" | "rti-II";
  presentation: string;
  exportPlate: boolean;
  exportDecisionDate: string;
  ctReport: string;
  ctRetestRequired: boolean;
  ctQuote: Quote;
  platesQuote: Expense;
  transportQuote: Expense;
  ancillaryQuote: Expense; // Assurance, documents, essais, traduction, mandataire, etc.
  reception: "eu-complete" | "eu-completed" | "non-eu";
  cycle: "wltp" | "nedc";
  co2Gkm: number;
  powerCv: number;
  massKg: number;
  energy: Energy | "E85";
  electricKw: number;
  externallyRechargeable: boolean;
  urbanRangeKm: number;
  accessible: boolean;
  disabilityExempt: boolean;
  seats: number;
  dependentChildren: number;
  familyIntervalEligible: boolean;
  replacementOdometerUnresolved: boolean;
  qualifiedTitleKm: number; // Kilométrage cumulé qualifié à la délivrance.
  titleTiming: "actual" | "planned";
  history: "first-permanent" | "previous-french";
  firstTechnicalModification: boolean;
  becameTourism: boolean;
  lostAccessibilityExemption: boolean;
  previousCo2: PriorTax;
  previousMass: PriorTax;
}
export type ImportFacts = { readonly [K in keyof Fields]?: ImportFact<Fields[K]> };
export function read<T>(fact?: ImportFact<T>): T | undefined {
  return fact && "value" in fact && typeof fact.evidence === "string" && fact.evidence.trim() && isCivilDate(fact.observedOn) ? fact.value : undefined;
}
export function date(fact?: ImportFact<string>) {
  const d = read(fact);
  return isCivilDate(d) ? d : undefined;
}
export function integer(fact?: ImportFact<number>, minimum = 0) {
  const n = read(fact);
  return n !== undefined && Number.isSafeInteger(n) && n >= minimum ? n : undefined;
}
export function monthAnniversaries(d: string, count: number): readonly [string, string] {
  const target = new Date(d + "T00:00:00Z");
  const day = target.getUTCDate();
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + count + 1, 0);
  const lastDay = target.getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  const early = target.toISOString().slice(0, 10);
  if (day <= lastDay) return [early, early];
  target.setUTCDate(lastDay + 1);
  return [early, target.toISOString().slice(0, 10)];
}
export type Question = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
type Trace = { readonly source: ImportSourceId; readonly on: string };
export type ImportPost = (
  | { status: "calculated"; cents: number; formula: string; liquidation?: {
      baseCents: number; discountPercent: number; discountedCents: number; capBalanceCents?: number;
    } }
  | { status: "not-calculated"; question: Question; reason: string }
  | { status: "out-of-scope"; reason: string }
  | { status: "estimate"; cents: number; assumptions: string; quotedOn: string }
) & { rules: readonly Trace[]; registrationRules?: readonly Rule[] };
export function unknown(question: Question, reason: string): ImportPost {
  return { status: "not-calculated", question, reason, rules: [] };
}
export function outside(reason: string): ImportPost {
  return { status: "out-of-scope", reason, rules: [] };
}
export function amount(cents: number, formula: string): ImportPost {
  if (!Number.isSafeInteger(cents) || cents < 0) return unknown(7, "Montant non représentable en centimes.");
  return { status: "calculated", cents, formula, rules: [] };
}
export function quote(fact?: ImportFact<Expense>): ImportPost {
  const q = read(fact);
  if (q === "not-incurred") return outside("Absence de débours confirmée sur pièce.");
  return fact && "observedOn" in fact && q && Number.isSafeInteger(q.cents) && q.cents >= 0 && q.assumptions.trim()
    ? { status: "estimate", cents: q.cents, quotedOn: fact.observedOn, assumptions: q.assumptions, rules: [] }
    : unknown(3, "Obtenir un devis daté en euros ou confirmer l’absence de frais.");
}
export function evidence(post: ImportPost, on: string, ...sources: ImportSourceId[]): ImportPost {
  for (const id of sources) {
    const source = importSources[id];
    if (on < source.coveredFrom || ("coveredTo" in source && on > source.coveredTo) || (source.effectiveTo && on > source.effectiveTo)) {
      return { ...unknown(7, "Version absente pour " + id + " au " + on), rules: [...post.rules, { source: id, on }] };
    }
  }
  return { ...post, rules: [...post.rules, ...sources.map(source => ({ source, on }))] };
}
