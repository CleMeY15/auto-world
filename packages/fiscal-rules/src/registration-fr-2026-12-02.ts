import type { SourceId } from "./sources.js";

export const regions = {
  ARA: "Auvergne-Rhône-Alpes",
  BFC: "Bourgogne-Franche-Comté",
  BRE: "Bretagne",
  CVL: "Centre-Val de Loire",
  COR: "Corse",
  GES: "Grand Est",
  HDF: "Hauts-de-France",
  IDF: "Île-de-France",
  NOR: "Normandie",
  NAQ: "Nouvelle-Aquitaine",
  OCC: "Occitanie",
  PDL: "Pays de la Loire",
  PAC: "Provence-Alpes-Côte d’Azur",
} as const;

export type Region = keyof typeof regions;
export const contractVersion = "1.0.0";
export const corridorId = "fr-occasion-vp-mutation";
export const composition = ["base", "surcharge", "energy", "age", "round"] as const;

type Role = "event" | "base" | "territory" | "age" | "surcharge" | "round" | "energy" | "fuel-hybrid" | "fixed" | "shipment";
type Unit = "cents" | "cents/CV" | "coefficient" | "years" | "policy";
type RuleValue = number | "ordinary" | "nearest-euro-half-up" | "delivery" | "habitual-home-or-cpi-application";

export interface Rule {
  readonly series: string;
  readonly version: string;
  readonly previousVersion?: string;
  readonly role: Role;
  readonly territory: Region | "FR";
  readonly value: RuleValue;
  readonly unit: Unit;
  readonly effectiveFrom: string | null;
  readonly effectiveTo: string | null;
  readonly coveredFrom: string;
  readonly coveredTo: string | null;
  readonly sources: readonly SourceId[];
}

export interface Publication {
  readonly id: string;
  readonly previousPublication?: string;
  readonly contract: typeof contractVersion;
  readonly composition: typeof composition;
  readonly rules: readonly Rule[];
}

function rule(
  role: Role,
  territory: Rule["territory"],
  value: RuleValue,
  unit: Unit,
  effectiveFrom: Rule["effectiveFrom"],
  coveredFrom: string,
  coveredTo: Rule["coveredTo"],
  sources: Rule["sources"],
  effectiveTo: Rule["effectiveTo"] = null,
): Rule {
  const post = role === "event" ? "Y1-Y4" : role === "fixed" ? "Y4" : role === "shipment" ? "Y5" : "Y1";
  const series = `${corridorId}/${post}/${territory}/${role}`;
  return { series, version: `${series}@${coveredFrom}.1`, territory, role, value, unit, effectiveFrom, effectiveTo, coveredFrom, coveredTo, sources };
}

const dossierDate = "2026-12-02";
const yearEnd = "2026-12-31";
const metropolitanRegions = Object.keys(regions) as Region[];

function base(
  region: Region,
  cents: number,
  effect: string | null,
  from: string,
  sources: Rule["sources"],
  to = dossierDate,
  end: string | null = null,
) {
  return rule("base", region, cents, "cents/CV", effect, from, to, sources, end);
}

export const registrationFr20261202Original: Publication = {
  id: "fr-occasion-vp-2026-12-02.1",
  contract: contractVersion,
  composition,
  rules: [
    rule("event", "FR", "delivery", "policy", "2022-01-01", "2022-01-01", null, ["event", "cpi", "payment"]),
    rule("territory", "FR", "habitual-home-or-cpi-application", "policy", "2022-01-01", "2022-01-01", null, ["base", "home", "application"]),
    rule("age", "FR", 10, "years", "2022-01-01", "2022-01-01", null, ["age", "energyDoctrine"]),
    rule("round", "FR", "nearest-euro-half-up", "policy", "2024-01-01", "2024-01-01", null, ["round"]),
    rule("fixed", "FR", 1100, "cents", "2022-01-01", "2022-01-01", null, ["fixed"]),
    rule("shipment", "FR", 276, "cents", "2015-09-28", "2015-09-28", null, ["shipment", "shipmentEvent"]),
    rule("fuel-hybrid", "FR", "ordinary", "policy", "2025-02-16", "2025-02-16", dossierDate, ["hybrid", "energyCodes"]),
    rule("fuel-hybrid", "HDF", "ordinary", "policy", "2025-03-01", "2025-03-01", dossierDate, ["hybrid", "energyCodes", "energyDoctrine"]),
    rule("surcharge", "IDF", 0, "cents/CV", null, "2024-01-01", "2026-02-28", ["idf", "idf0", "idf14"], "2026-02-28"),
    rule("surcharge", "IDF", 1400, "cents/CV", "2026-03-01", "2026-03-01", yearEnd, ["idf14", "surcharge"], yearEnd),
    rule("energy", "HDF", 0, "coefficient", null, "2026-01-01", "2026-03-31", ["hdfEnergy", "energy", "energyCodes"], "2026-03-31"),
    rule("energy", "HDF", 0.5, "coefficient", "2026-04-01", "2026-04-01", dossierDate, ["hdfEnergy", "energy", "energyDoctrine", "energyCodes"]),
    ...metropolitanRegions.map((region) =>
      rule("energy", region, 0, "coefficient", "2025-02-16", "2025-02-16", "2025-04-30",
        ["energy", "energyDoctrine", "energyCodes"], "2025-04-30")),
    ...metropolitanRegions.filter((region) => region !== "HDF").map((region) => rule("energy", region, "ordinary", "coefficient", null, "2026-01-01", dossierDate, ["normalEnergy", "energyDoctrine", "energyCodes"])),
    base("ARA", 4300, null, "2025-01-01", ["ara", "dila2026"]),
    base("BFC", 5500, null, "2025-06-30", ["bfc55"], "2025-06-30", "2025-06-30"),
    base("BFC", 6000, "2025-07-01", "2025-07-01", ["bfc", "bfc55", "dila2026"]),
    base("BRE", 5500, null, "2025-01-31", ["bre"], "2025-01-31", "2025-01-31"),
    base("BRE", 6000, "2025-02-01", "2025-02-01", ["bre", "dila2026"]),
    base("CVL", 5500, null, "2024-12-31", ["cvl55"], "2024-12-31", "2024-12-31"),
    base("CVL", 6000, "2025-01-01", "2025-01-01", ["cvl", "dila2026"]),
    base("COR", 4300, null, "2025-12-31", ["corse43", "corse"], "2025-12-31", "2025-12-31"),
    base("COR", 5300, "2026-01-01", "2026-01-01", ["corse"], yearEnd),
    base("GES", 4800, null, "2025-01-31", ["ges"], "2025-01-31", "2025-01-31"),
    base("GES", 6000, "2025-02-01", "2025-02-01", ["ges", "dila2026"]),
    base("HDF", 4200, "2025-03-01", "2025-03-01", ["hdf42", "hdf"], "2026-03-31", "2026-03-31"),
    base("HDF", 4300, "2026-04-01", "2026-04-01", ["hdf", "dila2026"]),
    base("IDF", 5495, "2024-01-01", "2024-01-01", ["idf", "idf0", "dila2026"], yearEnd),
    base("NOR", 4600, null, "2024-12-31", ["norm"], "2024-12-31", "2024-12-31"),
    base("NOR", 6000, "2025-01-01", "2025-01-01", ["norm", "dila2026"]),
    base("NAQ", 5300, "2025-01-01", "2025-01-01", ["naq53", "naq"], "2026-02-28", "2026-02-28"),
    base("NAQ", 5800, "2026-03-01", "2026-03-01", ["naq", "dila2026"]),
    base("OCC", 5950, null, "2026-01-08", ["occ", "dila2026"]),
    base("PDL", 5100, null, "2026-01-01", ["pdl"]),
    base("PAC", 5900, "2025-01-01", "2025-01-01", ["paca59"], "2025-12-31", "2025-12-31"),
    base("PAC", 6000, "2026-01-01", "2026-01-01", ["paca", "dila2026"]),
  ],
};

export const registrationFr20261202: Publication = {
  ...registrationFr20261202Original,
  id: "fr-occasion-vp-2026-12-02.2",
  previousPublication: registrationFr20261202Original.id,
  rules: registrationFr20261202Original.rules.map((entry) =>
    entry.role === "fuel-hybrid" && entry.territory === "HDF" ? {
      ...entry,
      version: `${entry.series}@${entry.coveredFrom}.2`,
      previousVersion: entry.version,
      sources: ["hybrid", "energyCodes", "hdfHybridDoctrine"],
    } : entry),
};
