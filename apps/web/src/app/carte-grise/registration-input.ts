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

function declared<T>(value: T): Fact<T> {
  return { value, confidence: "declared", provenance: "declared" };
}

export function toFacts(fields: Fields): RegistrationFacts {
  const { scope, title, region, power, energy, first, issue, timing, shipping } = fields;
  const territory = hasKey(regions, region) ? declared<Region>(region) : undefined;
  return {
    corridor: hasKey(scopes, scope) ? declared(scope) : undefined,
    event: hasKey(titles, title) && hasKey(timings, timing) && isCivilDate(issue) ? declared<TaxEvent>({
      title, procedure: "ordinary-transfer", date: issue,
      timing: timing === "planned" ? "planned" : "actual",
      basis: timing === "payment" ? "linked-payment" : "delivery",
    }) : undefined,
    homeRegion: title === "definitive" ? territory : undefined,
    cpiApplicationRegion: title === "taxable-cpi" || title === "identical-after-cpi" ? territory : undefined,
    powerCv: /^[0-9]{1,14}$/u.test(power) ? declared(Number(power)) : undefined,
    energy: hasKey(energies, energy) ? declared(energy) : undefined,
    firstRegistration: isCivilDate(first) ? declared(first) : undefined,
    shipmentDate: isCivilDate(shipping) ? declared(shipping) : undefined,
  };
}

export function readFields(params: URLSearchParams): Fields {
  const safe = (key: keyof Fields, values: object) => {
    const value = params.get(key) ?? "";
    return hasKey(values, value) ? value : "";
  };
  const date = (key: keyof Fields) => {
    const value = params.get(key) ?? "";
    return isCivilDate(value) ? value : "";
  };
  const power = params.get("power") ?? "";
  return {
    scope: safe("scope", scopes), title: safe("title", titles), region: safe("region", regions),
    timing: safe("timing", timings), energy: safe("energy", energies),
    first: date("first"), issue: date("issue"), shipping: date("shipping"),
    power: /^[0-9]{1,14}$/u.test(power) ? power : "",
  };
}

export function parisToday(now: Date) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"].map((unit) => parts.find(({ type }) => type === unit)?.value).join("-");
}
