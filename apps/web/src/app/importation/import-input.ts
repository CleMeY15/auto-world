import { importPublication, isCivilDate, type Expense, type ImportFact, type ImportFacts, type Quote } from "@auto-world/fiscal-rules";
import { parisToday } from "../carte-grise/registration-input.ts";
import { copy, fields, postNames, type Field } from "./import-labels.ts";

export type Inputs = Partial<Record<Field, string>>;
export const expenses = ["ct", "plates", "transport", "ancillary"] as const;
export type ExpenseName = typeof expenses[number];
export type ExpenseInput = { status?: string; amount?: string; date?: string };
export type Expenses = Partial<Record<ExpenseName, ExpenseInput>>;

export function cents(raw: string) {
  if (/^\d{1,3}(?:[ \u00a0\u202f]\d{3}){1,2}(?:[.,]\d{1,2})?$/u.test(raw)) raw = raw.replace(/[ \u00a0\u202f]/gu, "");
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

const departmentsByRegion: Record<string, readonly string[]> = {
  ARA: "01 03 07 15 26 38 42 43 63 69 73 74".split(" "),
  BFC: "21 25 39 58 70 71 89 90".split(" "),
  BRE: "22 29 35 56".split(" "),
  COR: ["2A", "2B"],
  CVL: "18 28 36 37 41 45".split(" "),
  GES: "08 10 51 52 54 55 57 67 68 88".split(" "),
  HDF: "02 59 60 62 80".split(" "),
  IDF: "75 77 78 91 92 93 94 95".split(" "),
  NAQ: "16 17 19 23 24 33 40 47 64 79 86 87".split(" "),
  NOR: "14 27 50 61 76".split(" "),
  OCC: "09 11 12 30 31 32 34 46 48 65 66 81 82".split(" "),
  PAC: "04 05 06 13 83 84".split(" "),
  PDL: "44 49 53 72 85".split(" "),
};

export function fieldError(key: Field, input: Inputs, today?: string) {
  const raw = input[key];
  if (!raw) return;
  const format = fields[key][2];
  if (typeof format === "object") return Object.hasOwn(format, raw) ? undefined : "Choisissez une valeur dans la liste.";
  if (format === "date") {
    if (!isCivilDate(raw)) return "Indiquez une date civile valide.";
    if (key === "titleDate" && input.titleTiming === "actual" && raw > (today ?? parisToday(new Date()))) return copy.futureTitle;
    if (key === "delivery" && input.firstService && raw < input.firstService) return "La livraison précède la mise en service.";
    if (key === "titleDate" && input.firstRegistration && raw < input.firstRegistration) return "La délivrance précède la première immatriculation.";
    if (key === "shipment" && input.titleDate && raw < input.titleDate) return "L’envoi précède la délivrance.";
    if (key === "wwDate" && input.titleDate && raw > input.titleDate) return "Le WW est postérieur au titre définitif.";
    return;
  }
  if (format === "department") {
    if (!Object.values(departmentsByRegion).some(departments => departments.includes(raw))) return "Indiquez un département métropolitain, par exemple 06.";
    if (input.homeRegion && Object.hasOwn(departmentsByRegion, input.homeRegion) && !departmentsByRegion[input.homeRegion]!.includes(raw)) return "Le département et la région du domicile doivent correspondre.";
    return;
  }
  if (numeric(key, raw) === undefined) return format === "money" ? "Indiquez un montant en euros avec deux décimales au maximum." : format === "positive" ? "Indiquez un entier positif." : "Vérifiez la valeur et l’unité indiquée.";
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
    return visible(key, input) && !fieldError(key, input, today) ? input[key] || undefined : undefined;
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
