import { anniversaries, isCivilDate } from "./dates.js";
import {
  contractVersion, registrationFr20261202, registrationFr20261202Original, regions,
  type Publication, type Rule, type Region,
} from "./registration-fr-2026-12-02.js";
import { sources } from "./sources.js";

export { contractVersion, isCivilDate, registrationFr20261202, registrationFr20261202Original, regions, sources };
export type { Publication, Rule, Region };

export const fiscalRulesBoundary = {
  name: "@auto-world/fiscal-rules",
  kind: "package",
  status: "active",
} as const;

type DeclaredFact<T> = {
  readonly value: T;
  readonly provenance: "declared" | "certificate" | "procedure";
  readonly confidence: "declared" | "supported";
};

export type Fact<T> =
  | DeclaredFact<T>
  | { readonly confidence: "conflicting"; readonly observations: readonly DeclaredFact<T>[] };

export type Energy = "essence" | "gazole" | "fuel-hybrid" | "EL" | "H2" | "HE" | "HH";
export type Title = "definitive" | "taxable-cpi" | "identical-after-cpi";

export interface TaxEvent {
  readonly title: Title;
  readonly procedure: "ordinary-transfer";
  readonly date: string;
  readonly timing: "actual" | "planned";
  readonly basis: "delivery" | "linked-payment";
}

export interface RegistrationFacts {
  // Confirmer ensemble acheteur particulier, VP/M1 d’occasion déjà immatriculée
  // en France comme véhicule de tourisme, mutation ordinaire, expédition métropolitaine.
  readonly corridor?: Fact<"ordinary" | "excluded">;
  readonly event?: Fact<Partial<TaxEvent>>;
  readonly homeRegion?: Fact<Region>;
  readonly cpiApplicationRegion?: Fact<Region>;
  readonly powerCv?: Fact<number>;
  readonly energy?: Fact<Energy>;
  readonly firstRegistration?: Fact<string>;
  readonly shipmentDate?: Fact<string>;
}

type FactKey = keyof RegistrationFacts;
type SelectRule = (role: Rule["role"], territory: Rule["territory"], date: string, planned?: boolean) => Rule | undefined;
type Reason =
  | "scope-unknown" | "scope-excluded" | "event-unknown" | "region-unknown"
  | "power-unknown" | "energy-unknown" | "first-registration-invalid"
  | "fact-conflict" | "leap-anniversary" | "coverage-gap" | "rule-conflict"
  | "shipment-transition" | "shipment-date-unknown" | "shipment-before-issue" | "stale-source";

interface Trace {
  readonly publication: string;
  readonly contract: string;
  readonly facts: RegistrationFacts;
  readonly rules: readonly Rule[];
  readonly evaluatedOn: string;
  readonly effectiveDate?: string;
}

export type Post = Trace & (
  | { readonly status: "calculated"; readonly cents: number; readonly formula: string }
  | { readonly status: "not-calculated" | "out-of-scope"; readonly reason: Reason }
);

export interface Estimate {
  readonly posts: Readonly<Record<"Y1" | "Y4" | "Y5", Post>>;
  readonly totalCents?: number;
  readonly stale: boolean;
  readonly scope: "confirmed" | "unknown" | "excluded";
}

type Outcome = Omit<Extract<Post, { status: "calculated" }>, keyof Trace>
  | Omit<Extract<Post, { reason: Reason }>, keyof Trace>;

function value<T>(fact?: Fact<T>): T | undefined {
  return fact?.confidence === "conflicting" ? undefined : fact?.value;
}

function covers(rule: Rule, date: string) {
  return date >= rule.coveredFrom && (rule.coveredTo === null || date <= rule.coveredTo)
    && (rule.effectiveFrom === null || date >= rule.effectiveFrom)
    && (rule.effectiveTo === null || date <= rule.effectiveTo);
}

function stale(rule: Rule, asOf: string) {
  return rule.sources.some((id) => asOf > anniversaries(sources[id].consultedOn, 1)[1]);
}

function unresolved(reason: Reason): Outcome {
  return { status: "not-calculated", reason };
}

function calculated(cents: number, formula: string): Outcome {
  return { status: "calculated", cents, formula };
}

function formatCents(cents: number) {
  return (cents / 100).toFixed(2).replace(".", ",") + " €";
}

export function estimateRegistration(
  facts: RegistrationFacts,
  asOf: string,
  publication: Publication = registrationFr20261202,
): Estimate {
  if (!isCivilDate(asOf)) throw new RangeError("Date civile d’évaluation invalide");
  const scope = value(facts.corridor);
  const event = value(facts.event);
  const competingEvents = facts.event?.confidence === "conflicting" ? facts.event.observations : [];
  const title = event?.title;
  const supportedTitle = title === "definitive" || title === "taxable-cpi" || title === "identical-after-cpi";
  const eventDate = supportedTitle && event?.procedure === "ordinary-transfer"
    && (event.basis === "delivery" || event.basis === "linked-payment")
    && (event.timing === "actual" || event.timing === "planned")
    && isCivilDate(event.date) ? event.date : undefined;
  const issueDate = isCivilDate(event?.date) ? event.date : undefined;
  const regionKey = title === "definitive" ? "homeRegion" : "cpiApplicationRegion";
  const region = supportedTitle ? value(facts[regionKey]) : undefined;
  const territoryRules = publication.rules.filter((rule) => rule.territory === region && rule.role === "base");
  const latestTerritoryRule = territoryRules.reduce<Rule | undefined>(
    (latest, candidate) => !latest || candidate.coveredFrom > latest.coveredFrom ? candidate : latest, undefined,
  );
  let staleEvidence = territoryRules.some((rule) =>
    rule.coveredFrom === latestTerritoryRule?.coveredFrom && stale(rule, asOf));

  function post(
    keys: readonly FactKey[],
    date: string | undefined,
    evaluate: (use: SelectRule) => Outcome,
    optionalFacts: readonly FactKey[] = [],
  ): Post {
    const rules: Rule[] = [];
    let failure: Reason | undefined;

    function select(role: Rule["role"], territory: Rule["territory"], on: string, planned = event?.timing === "planned") {
      const candidates = publication.rules.filter((rule) => rule.role === role && rule.territory === territory && covers(rule, on));
      if (candidates.length > 1) candidates.sort((a, b) => a.version < b.version ? -1 : a.version > b.version ? 1 : 0);
      for (const candidate of candidates) {
        if (!rules.includes(candidate)) rules.push(candidate);
      }
      const [rule] = candidates;
      if (!rule || candidates.length !== 1) {
        failure ??= candidates.length ? "rule-conflict" : "coverage-gap";
        return undefined;
      }
      if (stale(rule, asOf)) {
        staleEvidence = true;
        if (on >= asOf || planned) {
          failure ??= "stale-source";
          return undefined;
        }
      }
      return rule;
    }

    const factKeys: readonly FactKey[] = ["corridor", ...keys, ...optionalFacts];
    const relevantFacts = Object.fromEntries(factKeys.flatMap((key) => facts[key] ? [[key, facts[key]]] : []));
    let outcome: Outcome;
    if (scope === "excluded") outcome = { status: "out-of-scope", reason: "scope-excluded" };
    else if (scope !== "ordinary") outcome = unresolved(facts.corridor?.confidence === "conflicting" ? "fact-conflict" : "scope-unknown");
    else if (keys.some((key) => facts[key]?.confidence === "conflicting")) outcome = unresolved("fact-conflict");
    else outcome = evaluate(select);
    return {
      ...(failure ? unresolved(failure) : outcome),
      publication: publication.id,
      contract: publication.contract,
      facts: relevantFacts,
      rules,
      evaluatedOn: asOf,
      effectiveDate: date,
    };
  }

  const Y1 = post(["event", regionKey, "powerCv", "energy", "firstRegistration"], eventDate, (use) => {
    if (!eventDate) return unresolved("event-unknown");
    if (!region || !Object.hasOwn(regions, region)) return unresolved("region-unknown");
    const cv = value(facts.powerCv);
    if (cv === undefined || !Number.isSafeInteger(cv) || cv <= 0) {
      return unresolved("power-unknown");
    }
    const energy = value(facts.energy);
    if (!energy) return unresolved("energy-unknown");
    const first = value(facts.firstRegistration);
    if (!first || !isCivilDate(first) || first > eventDate) return unresolved("first-registration-invalid");

    const base = use("base", region, eventDate)?.value;
    const surcharge = region === "IDF" ? use("surcharge", region, eventDate)?.value : 0;
    const eventRule = use("event", "FR", eventDate);
    const territory = use("territory", "FR", eventDate);
    const rounding = use("round", "FR", eventDate);
    if (typeof base !== "number" || typeof surcharge !== "number" || !eventRule || !territory || !rounding) {
      return unresolved("coverage-gap");
    }

    let coefficient: Rule["value"] = "ordinary";
    if (energy === "EL" || energy === "H2" || energy === "HE" || energy === "HH") {
      const modulation = use("energy", region, eventDate);
      if (!modulation) return unresolved("coverage-gap");
      coefficient = modulation.value;
    } else if (energy === "fuel-hybrid") {
      if (!use("fuel-hybrid", region === "HDF" ? "HDF" : "FR", eventDate)) return unresolved("coverage-gap");
    } else if (energy !== "essence" && energy !== "gazole") {
      return unresolved("energy-unknown");
    }

    const doubledCents = (base + surcharge) * cv * 2;
    if (!Number.isSafeInteger(doubledCents + 100)) return unresolved("power-unknown");
    const round = (numerator: number) => Math.floor((numerator + 100) / 200) * 100;
    let numerator = doubledCents;
    if (coefficient === "ordinary") {
      const years = use("age", "FR", eventDate)?.value;
      if (typeof years !== "number") return unresolved("coverage-gap");
      const [early, late] = anniversaries(first, years);
      if (eventDate >= early && eventDate < late && round(doubledCents / 2) !== round(doubledCents)) {
        return unresolved("leap-anniversary");
      }
      if (eventDate >= late) numerator = doubledCents / 2;
    } else {
      if (coefficient !== 0 && coefficient !== 0.5) return unresolved("coverage-gap");
      numerator = coefficient === 0 ? 0 : doubledCents / 2;
    }
    const tariff = surcharge ? `(${formatCents(base)} + ${formatCents(surcharge)})` : formatCents(base);
    const factor = coefficient === 0 ? " × 0" : numerator !== doubledCents ? " ÷ 2" : "";
    return calculated(round(numerator), `${cv} CV × ${tariff}/CV${factor}, arrondi à l’euro.`);
  });

  const Y4 = post(["event"], eventDate, (use) => {
    if (!eventDate) return unresolved("event-unknown");
    const rule = use("fixed", "FR", eventDate);
    if (!use("event", "FR", eventDate) || typeof rule?.value !== "number") return unresolved("coverage-gap");
    return calculated(rule.value, `Taxe fixe de ${formatCents(rule.value)}, perçue une seule fois.`);
  });

  const shipment = value(facts.shipmentDate);
  const Y5 = post(shipment ? ["shipmentDate"] : ["event", "shipmentDate"], shipment ?? issueDate, (use) => {
    if (shipment !== undefined && !isCivilDate(shipment)) return unresolved("shipment-date-unknown");
    const date = shipment ?? issueDate;
    if (!date) return unresolved("shipment-date-unknown");
    const issueDates = competingEvents.length ? competingEvents.map(({ value }) => value.date) : [issueDate];
    if (!issueDates.every(isCivilDate)) return unresolved("event-unknown");
    if (issueDates.some((issue) => issue > date)) return unresolved("shipment-before-issue");

    // Un statut absent exige la validité du tarif aussi bien en prévision qu’en historique.
    const planned = competingEvents.length
      ? competingEvents.some(({ value }) => value.timing !== "actual")
      : event?.timing !== "actual";
    const rule = use("shipment", "FR", date, planned);
    if (typeof rule?.value !== "number") return unresolved("coverage-gap");

    for (const issue of issueDates) {
      if (issue !== date && use("shipment", "FR", issue, planned)?.value !== rule.value) {
        return unresolved("shipment-transition");
      }
    }
    const shipmentRules = publication.rules.filter((candidate) => candidate.role === "shipment" && candidate.territory === "FR");
    if (!shipment && (rule.coveredTo !== null || rule.effectiveTo !== null
      || shipmentRules.some((candidate) => candidate.coveredFrom > date))) {
      return unresolved("shipment-transition");
    }
    return calculated(rule.value, `Redevance de ${formatCents(rule.value)} pour l’envoi du titre définitif.`);
  }, shipment ? ["event"] : []);

  const result: Estimate = {
    posts: { Y1, Y4, Y5 },
    stale: staleEvidence,
    scope: scope === "ordinary" ? "confirmed" : scope === "excluded" ? "excluded" : "unknown",
  };
  if (Y1.status === "calculated" && Y4.status === "calculated" && Y5.status === "calculated") {
    return { ...result, totalCents: Y1.cents + Y4.cents + Y5.cents };
  }
  return result;
}

export { estimateImportDeFr, type ImportEstimate, type ImportPostKey } from "./import-de-fr.js";
export { importPublication } from "./import-facts.js";
export type { ImportFacts, ImportFact, ImportPost, Quote, PriorTax, Expense, Question } from "./import-facts.js";
export { importSources, type ImportSourceId } from "./sources.js";
