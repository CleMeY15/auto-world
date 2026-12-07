import { importPublication, isCivilDate, type Expense, type ImportFact, type ImportFacts, type Quote } from "@auto-world/fiscal-rules";
import { fields, postNames, type Field } from "./import-labels.ts";

export type Inputs = Partial<Record<Field, string>>;
export const expenses = ["ct", "plates", "transport", "ancillary"] as const;
export type ExpenseName = typeof expenses[number];
export type ExpenseInput = { status?: string; amount?: string; date?: string };
export type Expenses = Partial<Record<ExpenseName, ExpenseInput>>;

export function cents(raw: string) {
  if (!/^\d{1,9}(?:[.,]\d{1,2})?$/u.test(raw)) return undefined;
  const [whole, fraction = ""] = raw.replace(",", ".").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

function numeric(key: Field, raw: string) {
  const format = fields[key][2];
  if (format === "money") return cents(raw);
  const decimal = format === "decimal" || format === "positiveDecimal";
  const valid = decimal ? /^\d{1,8}(?:[.,]\d{1,3})?$/u : /^\d{1,8}$/u;
  const value = Number(raw.replace(",", "."));
  if (!valid.test(raw) || ((format === "positive" || format === "positiveDecimal") && value <= 0)) return undefined;
  return value;
}

export function fieldError(key: Field, input: Inputs) {
  const raw = input[key];
  if (!raw) return;
  const format = fields[key][2];
  if (typeof format === "object") return Object.hasOwn(format, raw) ? undefined : "Choisissez une valeur dans la liste.";
  if (format === "date") {
    if (!isCivilDate(raw)) return "Indiquez une date civile valide.";
    if (key === "delivery" && input.firstService && raw < input.firstService) return "La livraison précède la mise en service.";
    if (key === "titleDate" && input.firstRegistration && raw < input.firstRegistration) return "La délivrance précède la première immatriculation.";
    if (key === "shipment" && input.titleDate && raw < input.titleDate) return "L’envoi précède la délivrance.";
    if (key === "wwDate" && input.titleDate && raw > input.titleDate) return "Le WW est postérieur au titre définitif.";
    return;
  }
  if (format === "department") return /^(?:0[1-9]|[1-8][0-9]|9[0-5]|2[AB])$/u.test(raw) && raw !== "20" ? undefined : "Indiquez un département métropolitain, par exemple 06.";
  if (numeric(key, raw) === undefined) return format === "money" ? "Indiquez un montant en euros avec deux décimales au maximum." : "Vérifiez la valeur et l’unité indiquée.";
}

export function visible(key: Field, input: Inputs) {
  switch (key) {
    case "cpiRegion": return input.title === "ordinary-cpi-identical-final";
    case "wwDate": return input.ww === "issued-taxable";
    case "exportDecisionDate": return input.exportPlate === "yes";
    case "presentation": return !!input.conformity && input.conformity !== "provided";
    case "urbanRangeKm": return input.energy === "fuel-hybrid" && input.externallyRechargeable === "yes";
    case "externallyRechargeable": case "electricKw": return input.energy === "fuel-hybrid";
    default: return true;
  }
}

export function expenseQuote(name: ExpenseName, input?: ExpenseInput): ImportFact<Quote> | undefined {
  const value = cents(input?.amount ?? "");
  if (input?.status !== "quote" || value === undefined || !isCivilDate(input.date)) return;
  return { value: { cents: value, assumptions: "Devis pour ce poste uniquement : " + postNames[name] }, observedOn: input.date, evidence: "Devis déclaré" };
}

export function importFacts(input: Inputs, costs: Expenses, today: string): ImportFacts {
  function fact<T>(value: T | undefined, evidence: string, observedOn = today): ImportFact<T> | undefined {
    return value === undefined ? undefined : { value, evidence, observedOn };
  }
  function raw(key: Field) {
    return visible(key, input) && !fieldError(key, input) ? input[key] || undefined : undefined;
  }
  function option<K extends Field>(key: K) {
    // raw() vérifie l’appartenance à la liste fermée de ce champ.
    return fact(raw(key) as keyof (typeof fields)[K][2] & string | undefined, fields[key][1]);
  }
  function flag(key: Field) {
    const value = raw(key);
    return fact(value === undefined ? undefined : value === "yes", fields[key][1]);
  }
  function number(key: Field) {
    return fact(numeric(key, raw(key) ?? ""), fields[key][1]);
  }
  function text(key: Field) { return fact(raw(key), fields[key][1]); }
  function expense(key: ExpenseName): ImportFact<Expense> | undefined {
    return costs[key]?.status === "absent" ? fact("not-incurred" as const, "Absence de frais confirmée") : expenseQuote(key, costs[key]);
  }
  const inScope = raw("corridor") === "de-fr-private-m1";
  const atTitle = raw("titleDate");
  return {
    history: fact(inScope ? "first-permanent" : undefined, fields.corridor[1]),
    pickupByBuyer: fact(inScope || undefined, fields.corridor[1]),
    qualifiedTitleKm: atTitle ? fact(numeric("qualifiedTitleKm", raw("qualifiedTitleKm") ?? ""), fields.qualifiedTitleKm[1], atTitle) : undefined,
    ctQuote: expenseQuote("ct", costs.ct), platesQuote: expense("plates"), transportQuote: expense("transport"), ancillaryQuote: expense("ancillary"),
    corridor: option("corridor"),
    seller: option("seller"),
    energy: option("energy"),
    cycle: option("cycle"),
    homeRegion: option("homeRegion"),
    title: option("title"),
    titleTiming: option("titleTiming"),
    cpiRegion: option("cpiRegion"),
    ww: option("ww"),
    reception: option("reception"),
    conformity: option("conformity"),
    deliveryKm: number("deliveryKm"),
    co2Gkm: number("co2Gkm"),
    massKg: number("massKg"),
    powerCv: number("powerCv"),
    pricePaidEuroCents: number("pricePaidEuroCents"),
    netEuroCents: number("netEuroCents"),
    electricKw: number("electricKw"),
    urbanRangeKm: number("urbanRangeKm"),
    seats: number("seats"),
    dependentChildren: number("dependentChildren"),
    firstRegistration: text("firstRegistration"),
    delivery: text("delivery"),
    department: text("department"),
    firstService: text("firstService"),
    transfer: text("transfer"),
    shipment: text("shipment"),
    wwDate: text("wwDate"),
    quitusRequest: text("quitusRequest"),
    application: text("application"),
    presentation: text("presentation"),
    exportDecisionDate: text("exportDecisionDate"),
    ctReport: text("ctReport"),
    foreignVatToCorrect: flag("foreignVatToCorrect"),
    euCirculation: flag("euCirculation"),
    vatVehicle: flag("vatVehicle"),
    vinMatches: flag("vinMatches"),
    exportPlate: flag("exportPlate"),
    ctRetestRequired: flag("ctRetestRequired"),
    replacementOdometerUnresolved: flag("replacementOdometerUnresolved"),
    externallyRechargeable: flag("externallyRechargeable"),
    accessible: flag("accessible"),
    disabilityExempt: flag("disabilityExempt"),
    familyIntervalEligible: flag("familyIntervalEligible"),
    titleDate: raw("titleTiming") ? text("titleDate") : undefined,
  };
}

// Une liste positive exclut notamment les données du foyer, du domicile et des devis.
const publicFields: readonly Field[] = ["corridor","seller","firstRegistration","delivery","deliveryKm","energy","cycle","co2Gkm","massKg","powerCv","reception","title","titleDate","titleTiming","ww","wwDate"];
export const linkPrefix = "#importation?";
export function shareFragment(input: Inputs) {
  const params = new URLSearchParams({ jeu: importPublication });
  for (const key of publicFields) {
    const value = input[key];
    if (value && visible(key, input) && !fieldError(key, input)) params.set(key, value);
  }
  return linkPrefix + params.toString();
}
export function readFragment(hash: string): Inputs | undefined {
  if (!hash.startsWith(linkPrefix)) return {};
  const params = new URLSearchParams(hash.slice(linkPrefix.length));
  if (params.get("jeu") !== importPublication) return;
  for (const [key, value] of params) if (params.get(key) !== value) return;
  const input: Inputs = {};
  for (const key of publicFields) if (params.has(key)) input[key] = params.get(key)!;
  if (publicFields.some(key => fieldError(key, input))) return;
  return input;
}
