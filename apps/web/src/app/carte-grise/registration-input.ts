import {
  isCivilDate, regions, type Energy, type Fact, type RegistrationFacts, type Region, type TaxEvent, type Title,
} from "@auto-world/fiscal-rules";

export const scopes = {
  ordinary: "Oui, ma situation correspond",
  excluded: "Non, ma situation est différente",
} as const;

export const titles = {
  definitive: "Définitif sans CPI taxable",
  "taxable-cpi": "CPI taxable de mutation",
  "identical-after-cpi": "Définitif reprenant un CPI taxé",
} satisfies Record<Title, string>;

export const energies = {
  essence: "Essence",
  gazole: "Gazole",
  "fuel-hybrid": "Hybride avec carburant, GPL, GNV ou E85",
  EL: "Électricité (EL)",
  H2: "Hydrogène (H2)",
  HE: "Énergie code HE",
  HH: "Énergie code HH",
} satisfies Record<Energy, string>;

export const timings = {
  planned: "Délivrance prévue",
  actual: "Délivrance constatée",
  payment: "Paiement France Titres rattaché à ce titre",
} as const;

export const emptyFields = { scope: "", title: "", region: "", power: "", energy: "", first: "", timing: "", issue: "", shipping: "" };
export type Fields = typeof emptyFields;

function hasKey<T extends object>(record: T, key: string): key is keyof T & string {
  return Object.hasOwn(record, key);
}

type Field = keyof Fields;
const fieldKeys = Object.keys(emptyFields) as Field[];
export const powerConfirmationThreshold = 99;

function parsePower(power: string) {
  const cv = Number(power);
  return /^[0-9]+$/u.test(power) && Number.isSafeInteger(cv) ? cv : undefined;
}

export function needsPowerConfirmation(power: string) {
  return (parsePower(power) ?? 0) > powerConfirmationThreshold;
}

export function toFacts(
  fields: Fields,
  conflicts: readonly Field[] = [],
  powerConfirmed = false,
  issueAlternatives: readonly string[] = [],
): RegistrationFacts {
  const { scope, title, region, power, energy, first, issue, timing, shipping } = fields;
  const cv = needsPowerConfirmation(power) && !powerConfirmed ? undefined : parsePower(power);
  function fact<T>(keys: readonly Field[], value?: T): Fact<T> | undefined {
    // Une contradiction du lien ne fournit aucune observation fiscale qualifiée.
    if (keys.some((key) => conflicts.includes(key))) return { confidence: "conflicting", observations: [] };
    return value === undefined ? undefined : { value, confidence: "declared", provenance: "declared" };
  }
  const territory = fact<Region>(["region"], hasKey(regions, region) ? region : undefined);
  const eventTiming = hasKey(timings, timing) ? timing === "planned" ? "planned" : "actual" : undefined;
  const eventConflict = conflicts.some((key) => key === "title" || key === "timing" || key === "issue");
  const observedDates = conflicts.includes("issue") ? issueAlternatives : isCivilDate(issue) ? [issue] : [];
  const event: RegistrationFacts["event"] = eventConflict
    ? {
      confidence: "conflicting",
      observations: observedDates.map((date) => ({
        value: { date, timing: eventTiming }, confidence: "declared", provenance: "declared",
      })),
    }
    : fact<TaxEvent>([], hasKey(titles, title) && eventTiming && isCivilDate(issue) ? {
      title, procedure: "ordinary-transfer", date: issue, timing: eventTiming,
      basis: timing === "payment" ? "linked-payment" : "delivery",
    } : undefined);
  return {
    corridor: fact(["scope"], hasKey(scopes, scope) ? scope : undefined),
    event,
    homeRegion: title === "definitive" ? territory : undefined,
    cpiApplicationRegion: title === "taxable-cpi" || title === "identical-after-cpi" ? territory : undefined,
    powerCv: fact(["power"], cv),
    energy: fact<Energy>(["energy"], hasKey(energies, energy) ? energy : undefined),
    firstRegistration: fact(["first"], isCivilDate(first) ? first : undefined),
    shipmentDate: fact(["shipping"], isCivilDate(shipping) ? shipping : undefined),
  };
}

export function readUniqueParam(params: URLSearchParams, key: string) {
  const values = params.getAll(key);
  const value = values[0] ?? "";
  return values.some((entry) => entry !== value) ? undefined : value;
}

export function readFields(params: URLSearchParams) {
  const fields = { ...emptyFields };
  const conflicts: Field[] = [];
  for (const key of fieldKeys) {
    const value = readUniqueParam(params, key);
    if (value === undefined) conflicts.push(key);
    else fields[key] = value;
  }
  const { scope, title, region, timing, energy, first, issue, shipping, power } = fields;
  return {
    fields: {
      scope: hasKey(scopes, scope) ? scope : "",
      title: hasKey(titles, title) ? title : "",
      region: !conflicts.includes("title") && hasKey(regions, region) ? region : "",
      timing: hasKey(timings, timing) ? timing : "",
      energy: hasKey(energies, energy) ? energy : "",
      first: isCivilDate(first) ? first : "",
      issue: isCivilDate(issue) ? issue : "",
      shipping: isCivilDate(shipping) ? shipping : "",
      power: parsePower(power) === undefined ? "" : power,
    },
    conflicts,
    issueAlternatives: conflicts.includes("issue")
      ? [...new Set(params.getAll("issue").map((date) => isCivilDate(date) ? date : ""))].sort()
      : [],
  };
}

export function updateFields(fields: Fields, conflicts: readonly Field[], key: Field, value: string): Fields {
  const titleChanged = key === "title" && (conflicts.includes("title") || fields.title !== value);
  const regionChanged = titleChanged && (conflicts.includes("title") || (value === "definitive") !== (fields.title === "definitive"));
  const eventChanged = titleChanged || key === "timing" && fields.timing !== value;
  return { ...fields, ...(regionChanged ? { region: "" } : {}), ...(eventChanged ? { issue: "" } : {}), [key]: value };
}

const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });

export function formatCivilDate(date: string) {
  return isCivilDate(date) ? longDate.format(new Date(`${date}T00:00:00Z`)) : "";
}

export function parisToday(now: Date) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"].map((unit) => parts.find(({ type }) => type === unit)?.value).join("-");
}
