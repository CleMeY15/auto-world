import { cv, wltp } from "./import-tariffs-2026-12-07.js";
import { amount, date, evidence, integer, outside, monthAnniversaries, read, unknown, type ImportFacts, type ImportPost, type PriorTax } from "./import-facts.js";
import type { ImportSourceId } from "./sources.js";

const ageBands = [[3,3],[6,6],[9,9],[12,12],[18,16],[24,20],[36,28],[48,33],[60,38],[72,43],
  [84,48],[96,53],[108,58],[120,64],[132,70],[144,76],[156,82],[168,88],[180,94],[Infinity,100]] as const;
const useBands = [[20000,0],[25000,1],[30000,1.5],[35000,2],[40000,2.5],[45000,3],[Infinity,3.5]] as const;

function discount(f: ImportFacts, first: string, title: string) {
  const months = (Number(title.slice(0,4)) - Number(first.slice(0,4))) * 12
    + Number(title.slice(5,7)) - Number(first.slice(5,7));
  const current = monthAnniversaries(first, months);
  // Une borne du mois précédent peut tomber le 1er du mois de délivrance.
  const previous = months > 0 && title.endsWith("-01") ? monthAnniversaries(first, months - 1) : undefined;
  function roundedMonths(convention: 0 | 1) {
    if (previous?.[convention] === title) return months - 1;
    return title > current[convention] ? months + 1 : months;
  }
  const earlyAge = roundedMonths(0), lateAge = roundedMonths(1);
  const age = earlyAge === lateAge ? earlyAge : undefined;
  const ambiguous = "Convention de fin de mois décisive pour la tranche de décote.";
  if (title < "2025-03-01") {
    function annualPercent(boundary: string) {
      const completed = title < boundary ? months - 1 : months;
      return completed < 6 ? 0 : Math.min(100, 10 * (Math.floor(completed / 12) + 1));
    }
    const percent = annualPercent(current[0]);
    if (percent !== annualPercent(current[1])) return ambiguous;
    return { percent, source: "annual" as const, age };
  }
  const bandPercent = (n: number) => n === 0 ? 0 : ageBands.find(([end]) => n <= end)![1];
  const agePercent = bandPercent(earlyAge);
  if (agePercent !== bandPercent(lateAge)) return ambiguous;
  if (title < "2027-01-01" || agePercent === 100) return { percent: agePercent, source: "months" as const, age };
  const days = (Date.parse(title) - Date.parse(first)) / 86400000;
  const km = integer(f.qualifiedTitleKm);
  const reading = f.qualifiedTitleKm;
  const validReading = reading && "observedOn" in reading && reading.observedOn === title;
  const unresolvedReplacement = f.replacementOdometerUnresolved && read(f.replacementOdometerUnresolved) !== false;
  if (!days || !validReading || unresolvedReplacement || km === undefined || !Number.isSafeInteger(km * 365)) return undefined;
  const annualKm = Math.round(km * 365 / days);
  const usagePercent = useBands.find(([end]) => annualKm <= end)![1];
  return { percent: Math.min(100, agePercent + usagePercent), source: "usage" as const, age, days, annualKm, usagePercent };
}

function co2Tariff(f: ImportFacts, first: string, title: string, children: number) {
  const reception = read(f.reception);
  const method = reception === "non-eu" ? "cv" : reception && read(f.cycle);
  if (!method) return { post: unknown(5, "Établir la réception et le cycle homologué.") };
  let basis = method === "cv" ? integer(f.powerCv, 1) : integer(f.co2Gkm);
  if (basis === undefined) return { post: unknown(5, "Obtenir le P.6 français ou les émissions homologuées.") };
  const ethanol = read(f.energy) === "E85" && basis <= (method === "cv" ? 12 : 250);
  if (ethanol) basis = method === "cv" ? basis - 2 : basis * 3 / 5;
  function withRelief(post: ImportPost) {
    return ethanol ? evidence(post, title, "ethanol") : post;
  }
  basis = Math.max(0, basis - children * (method === "cv" ? 1 : 20));
  // Une assiette fractionnaire sous le seuil reste nulle quelle que soit
  // la convention d’arrondi. Suspendre seulement si la cellule peut changer.
  const rounding = unknown(6, "Arrondi de l’assiette E85 décisif à établir.");
  if (method === "nedc") {
    if (!Number.isInteger(basis) && Math.ceil(basis) >= 110 && Math.floor(basis) <= 184) return { post: withRelief(rounding) };
    const euros = basis < 110 ? 0 : basis === 110 ? 50 : basis === 184 ? 19641 : basis > 184 ? 20000 : undefined;
    if (first < "2020-01-01" || euros === undefined) return { post: unknown(5, "Cellule NEDC historique absente du dossier.") };
    return { post: withRelief(evidence(amount(euros * 100, "Ligne NEDC " + basis + " g/km"), first, "nedc")) };
  }
  if (method === "wltp" && (first < "2020-03-01" || title < (reception === "eu-completed" ? "2024-01-01" : "2021-01-01"))) {
    return { post: unknown(5, "Dates incompatibles avec la réception WLTP présentée.") };
  }
  const period = first < "2025-03-01" ? 2024 : first < "2026-01-01" ? 2025 : first < "2027-01-01" ? 2026 : 2027;
  const table = method === "cv" ? cv[period] : wltp[period];
  const lower = method === "cv" ? 2 : 102;
  const tariff = (n: number) => table[Math.min(table.length - 1, Math.max(0, n - lower))]!;
  const euros = tariff(Math.floor(basis));
  if (euros !== tariff(Math.ceil(basis))) return { post: withRelief(rounding) };
  const source: ImportSourceId = `${method}${period}`;
  return { post: withRelief(evidence(amount(euros * 100, `Barème ${method}, assiette ${basis} : ${euros} €.`), first, source)),
    maximum: table[table.length - 1]! * 100 };
}

function massTariff(f: ImportFacts, first: string, title: string, children: number): ImportPost {
  if (first < "2022-01-01") return evidence(amount(0, "Première immatriculation avant le malus masse."), first, "preMass");
  const source = first < "2024-01-01" ? "mass22" : first < "2026-01-01" ? "mass24" : "mass26";
  const threshold = source === "mass22" ? 1799 : source === "mass24" ? 1599 : 1499;
  const mass = read(f.massKg);
  if (mass === undefined || !Number.isFinite(mass) || mass <= 0) return unknown(5, "Obtenir la masse en service G.");
  let taxable = Math.max(0, Math.round(mass) - children * 200);
  const energySource = title < "2026-03-01" ? "massEnergyOld" : "massEnergy";
  const hybrid = read(f.energy) === "fuel-hybrid";
  if (taxable > threshold && hybrid) {
    const external = read(f.externallyRechargeable);
    const range = read(f.urbanRangeKm);
    const kw = read(f.electricKw);
    if (external === undefined || (external && (range === undefined || !Number.isFinite(range) || range < 0))) {
      return unknown(5, "Obtenir la qualification hybride et l’autonomie urbaine homologuée.");
    }
    const plug = external && range !== undefined && range > 50;
    if (plug && title >= "2026-03-01" && kw !== undefined && kw < 30) return unknown(5, "Catégories hybrides concurrentes : vérifier la réception.");
    if (first < "2025-01-01" && plug) return evidence(amount(0, "Rechargeable exonéré au millésime."), title, energySource);
    if (title < "2026-03-01" && !first.startsWith("2025") && !(first.startsWith("2024") && !plug)) return unknown(7, "Ancienne rédaction hybride de ce millésime à vérifier.");
    if (!plug && first >= "2027-01-01" && (kw === undefined || !Number.isFinite(kw) || kw < 0)) return unknown(5, "Puissance électrique de propulsion à établir.");
    const relief = plug ? Math.min(200, 0.15 * mass) : first < "2024-01-01" || (first >= "2027-01-01" && kw! < 30) ? 0 : 100;
    taxable -= relief;
  }
  const excess = Math.max(0, taxable - threshold);
  if (!Number.isInteger(excess)) return unknown(6, "Arrondi de la masse après abattement à qualifier.");
  // Les tarifs marginaux augmentent de 5 € à chaque borne suivante.
  let euros = excess * 10;
  if (source !== "mass22") {
    for (const boundary of [200, 300, 400, 500]) euros += Math.max(0, excess - boundary) * 5;
  }
  const result = evidence(amount(euros * 100, `Masse imposable ${taxable} kg, tranches marginales : ${euros} €.`), first, source);
  return hybrid && taxable + children * 200 !== Math.round(mass) ? evidence(result, title, energySource) : result;
}

function applyRights(post: ImportPost, f: ImportFacts, title: string, mass: boolean): ImportPost {
  const energy = read(f.energy);
  const accessible = read(f.accessible);
  const disability = read(f.disabilityExempt);
  const exempt = energy && ["EL","H2","HE","HH"].includes(energy);
  if (accessible || disability || exempt) {
    const id = accessible ? "accessible" : disability ? "disability" : !mass ? "electric" : title < "2026-03-01" ? "massEnergyOld" : "massEnergy";
    return evidence(amount(0, "Exonération établie : " + id), title, id);
  }
  if (post.status === "calculated" && post.cents === 0) return post;
  if (energy === undefined) return unknown(5, "Énergie homologuée nécessaire.");
  if (accessible === undefined || disability === undefined) return unknown(6, "Établir le droit personnel ou l’accessibilité.");
  return post;
}

function both(post: ImportPost) { return { co2: post, mass: post }; }
function liquidate(f: ImportFacts, first: string, title: string, children: number) {
  if (read(f.vinMatches) !== true) return both(unknown(5, "Rapprocher le VIN des pièces techniques."));
  if (first < "2015-01-01" && title >= "2025-03-01") return both(evidence(amount(0, "Première immatriculation antérieure à 2015."), title, "months"));
  const grid = co2Tariff(f, first, title, children);
  const outcome = discount(f, first, title);
  const discountInfo = typeof outcome === "string" ? undefined : outcome;
  const factor = discountInfo ? (100 - discountInfo.percent) * 2 : undefined;
  function reduce(post: ImportPost) {
    if (post.status !== "calculated" || !post.cents) return post;
    if (factor === undefined || !discountInfo) return unknown(7, typeof outcome === "string" ? outcome : "Obtenir le kilométrage cumulé qualifié à la délivrance et un âge positif.");
    if (!Number.isSafeInteger(post.cents * factor)) return unknown(7, "Montant avant arrondi hors plage entière sûre.");
    const euros = Math.round(post.cents * factor / 20000);
    const result = { ...amount(euros * 100, `${post.formula} Décote ${discountInfo.percent} %, arrondi à l’euro.`), rules: post.rules,
      liquidation: { baseCents: post.cents, discountPercent: discountInfo.percent, discountedCents: euros * 100 } };
    return evidence(result, title, "round", ...(discountInfo.source === "usage" ? ["months","usage"] as const : [discountInfo.source]));
  }
  const co2Base = applyRights(evidence(grid.post, title, "method"), f, title, false);
  const massBase = applyRights(massTariff(f, first, title, children), f, title, true);
  const co2 = reduce(co2Base);
  let mass = reduce(massBase);
  if (mass.status === "not-calculated" && co2.status === "calculated" && co2Base.status === "calculated"
      && grid.maximum !== undefined && co2Base.cents === grid.maximum && factor !== undefined) {
    mass = evidence({ ...amount(0, "Le CO₂ épuise le plafond commun décoté."), rules: co2.rules }, title, "cap");
  } else if (mass.status === "calculated" && mass.cents > 0) {
    if (co2.status !== "calculated" || co2Base.status !== "calculated" || grid.maximum === undefined || factor === undefined) {
      mass = unknown(5, "Plafond masse à établir avec le barème CO₂ WLTP ou CV.");
    } else {
      const balance = Math.round(grid.maximum * factor / 20000) * 100 - co2.cents;
      const afterSubtraction = Math.round((grid.maximum - co2Base.cents) * factor / 20000) * 100;
      const due = Math.min(mass.cents, balance);
      mass = due !== Math.min(mass.cents, afterSubtraction) ? unknown(6, "Ordre des arrondis décisif au plafond commun.")
        : evidence({ ...mass, cents: due, formula: `${mass.formula} Solde du plafond : ${balance} centimes.`, liquidation: mass.liquidation && { ...mass.liquidation, capBalanceCents: balance }, rules: [...mass.rules, ...co2.rules] }, title, "cap");
    }
  }
  return { co2, mass, discount: discountInfo };
}

// Les témoins de titres ultérieurs qualifient le fait générateur taxe par taxe.
// Ils ne rouvrent jamais les autres postes du corridor d'achat.
function later(post: ImportPost, f: ImportFacts, title: string, prior?: PriorTax) {
  const changed = read(f.firstTechnicalModification);
  const series = title < "2027-01-01" ? "later2026" : title < "2028-01-01" ? "later2027" : "later2028";
  const became = read(f.becameTourism), lost = read(f.lostAccessibilityExemption);
  let taxable: boolean | undefined;
  if (changed === false) taxable = false;
  else if (changed) {
    if (series === "later2026") taxable = became || lost || (became === false && lost === false ? false : undefined);
    else if (prior) taxable = prior !== "paid" && prior !== "zero-refund" && (series !== "later2027" || prior !== "zero-cap");
  }
  return evidence(taxable === undefined ? unknown(8, "Qualifier la première modification et l’origine du zéro pour cette taxe.")
    : taxable ? post : amount(0, "Aucun nouveau fait générateur de cette taxe."), title, series);
}
export function importMalus(f: ImportFacts) {
  const first = date(f.firstRegistration), title = date(f.titleDate);
  const history = read(f.history);
  const failure = !history || !read(f.title) ? unknown(5, "Qualifier la séquence des titres permanents.")
    : !first || !title || first > title ? unknown(5, "Dates d’immatriculation et de délivrance à établir.")
    : title < "2025-01-01" ? unknown(7, "Version de liquidation antérieure non couverte.") : undefined;
  if (failure || !first || !title) {
    const missing = failure ?? unknown(5, "Date inconnue.");
    return { ...both(missing), refund: missing };
  }
  const paid = liquidate(f, first, title, 0);
  if (history === "previous-french") return {
    ...paid, co2: later(paid.co2, f, title, read(f.previousCo2)), mass: later(paid.mass, f, title, read(f.previousMass)),
    refund: outside("Titre ultérieur hors corridor d’achat."),
  };
  const count = integer(f.dependentChildren), seats = integer(f.seats, 1), eligible = read(f.familyIntervalEligible);
  function refund() {
    if ((count !== undefined && count < 3) || (seats !== undefined && seats < 5) || eligible === false) return outside("Conditions familiales non remplies.");
    if (count === undefined || seats === undefined || eligible === undefined) return unknown(6, "Vérifier enfants, sièges et délai du foyer.");
    const net = liquidate(f, first!, title!, count);
    if (paid.co2.status !== "calculated" || paid.mass.status !== "calculated" || net.co2.status !== "calculated" || net.mass.status !== "calculated") {
      return unknown(6, "Liquider les deux taxes avant et après abattements familiaux.");
    }
    return evidence({ ...amount(paid.co2.cents + paid.mass.cents - net.co2.cents - net.mass.cents, "Taxes avancées moins taxes après abattements pour " + count + " enfants."),
      rules: [...paid.co2.rules, ...paid.mass.rules, ...net.co2.rules, ...net.mass.rules] }, title!, "family", "refund");
  }
  const trigger: ImportSourceId[] = ["trigger"];
  if (title >= "2026-01-01") trigger.push(title < "2027-01-01" ? "later2026" : title < "2028-01-01" ? "later2027" : "later2028");
  return { ...paid, co2: evidence(paid.co2, title, ...trigger), mass: evidence(paid.mass, title, ...trigger), refund: refund() };
}
