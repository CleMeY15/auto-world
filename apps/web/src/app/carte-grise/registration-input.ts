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
export const powerConfirmationThreshold = 99;

function parsePower(power: string) {
  const cv = Number(power);
  return /^[0-9]+$/u.test(power) && Number.isSafeInteger(cv) ? cv : undefined;
}

export function needsPowerConfirmation(power: string) {
  return (parsePower(power) ?? 0) > powerConfirmationThreshold;
}

function declared<T>(value: T | undefined): Fact<T> | undefined {
  return value === undefined ? undefined : { value, confidence: "declared", provenance: "declared" };
}

export function toFacts(fields: Fields, powerConfirmed = false): RegistrationFacts {
  const { scope, title, region, power, energy, first, issue, timing, shipping } = fields;
  const cv = needsPowerConfirmation(power) && !powerConfirmed ? undefined : parsePower(power);
  const territory = declared<Region>(hasKey(regions, region) ? region : undefined);
  const eventTiming = hasKey(timings, timing) ? timing === "planned" ? "planned" : "actual" : undefined;
  return {
    corridor: declared(hasKey(scopes, scope) ? scope : undefined),
    event: declared<Partial<TaxEvent>>(isCivilDate(issue) ? {
      date: issue,
      title: hasKey(titles, title) ? title : undefined,
      procedure: "ordinary-transfer",
      timing: eventTiming,
      basis: eventTiming ? timing === "payment" ? "linked-payment" : "delivery" : undefined,
    } : undefined),
    homeRegion: title === "definitive" ? territory : undefined,
    cpiApplicationRegion: title === "taxable-cpi" || title === "identical-after-cpi" ? territory : undefined,
    powerCv: declared(cv),
    energy: declared<Energy>(hasKey(energies, energy) ? energy : undefined),
    firstRegistration: declared(isCivilDate(first) ? first : undefined),
    shipmentDate: declared(isCivilDate(shipping) ? shipping : undefined),
  };
}

export function sanitizeFields(fields: Fields): Fields {
  const { scope, title, region, timing, energy, first, issue, shipping, power } = fields;
  return {
    scope: hasKey(scopes, scope) ? scope : "",
    title: hasKey(titles, title) ? title : "",
    region: hasKey(titles, title) && hasKey(regions, region) ? region : "",
    timing: hasKey(timings, timing) ? timing : "",
    energy: hasKey(energies, energy) ? energy : "",
    first: isCivilDate(first) ? first : "",
    issue: isCivilDate(issue) ? issue : "",
    shipping: isCivilDate(shipping) ? shipping : "",
    power: parsePower(power) === undefined ? "" : power,
  };
}

export function readRegistrationLink(params: URLSearchParams) {
  const unique = new Map<string, string>();
  for (const [key, value] of params) {
    if (unique.has(key) && unique.get(key) !== value) return { status: "conflicting" } as const;
    unique.set(key, value);
  }
  return {
    status: "valid",
    publicationId: unique.get("jeu"),
    fields: sanitizeFields({
      scope: unique.get("scope") ?? "",
      title: unique.get("title") ?? "",
      region: unique.get("region") ?? "",
      timing: unique.get("timing") ?? "",
      energy: unique.get("energy") ?? "",
      first: unique.get("first") ?? "",
      issue: unique.get("issue") ?? "",
      shipping: unique.get("shipping") ?? "",
      power: unique.get("power") ?? "",
    }),
  } as const;
}

export function updateFields(fields: Fields, key: Field, value: string): Fields {
  const titleChanged = key === "title" && fields.title !== value;
  const regionChanged = titleChanged && (!fields.title || (value === "definitive") !== (fields.title === "definitive"));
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
