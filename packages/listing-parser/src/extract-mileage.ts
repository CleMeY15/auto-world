import { admitted, classifyPrefix, decide, decideAll, type Candidate, type Decision } from "./candidates.js";
import { NUMBER_SOURCE, parseLocaleNumberHundredths } from "./numbers.js";
import { clausePrefix, type TextContext } from "./text.js";
import type { MileageValue } from "./types.js";

const MILES_TO_KM = 1.609344;
const NUMBER = new RegExp(NUMBER_SOURCE, "gu");
const UNIT = /^\s?(tkm|tsd\.?\s?km|tausend km|km|kms|kilom[eè]tres?|kilometer|mi|miles|meilen)(?![\p{L}/])/u;
const LABELED_NUMBER = /(?:(kilom[eé]trage|km au compteur|compteur|kilometerstand|km-stand|laufleistung|gefahren|mileage|odometer)\s*(?:[:=-]|de|d'environ)?|(?<![\p{L}])kms?\s*[:=])\s*(?:ca\.?|env\.?|environ|approx\.?)?\s*$/u;

const LABEL = /(?<![\p{L}])(kilom[eé]trage|km au compteur|au compteur|compteur|kilometerstand|km-stand|laufleistung(?: laut tacho)?|gefahren|mileage|odometer|affiche|totalise|a parcouru|has done|covered)(?![\p{L}])/gu;
const EXCLUSION = /(?<![\p{L}])(my old|my previous|mon ancienne|ma vieille|meine alte|mein alter|herstellergarantie|werksgarantie|anschlussgarantie|bis|bei|at|vers|avant|après|nach|tous les|toutes les|chaque|alle|every|autonomie|reichweite|range|jusqu'à|bis zu|up to|garantie|warranty|ancienne?|précédente?|mon autre|autre véhicule|vorherige[nrs]?|früher|previous|other|courroie|distribution|embrayage|vidange|révision|entretien|pneus|zahnriemen|steuerkette|kupplung|ölwechsel|inspektion|service|timing|clutch|tyres|tires|changée?s?|remplacée?s?|gewechselt|erneuert|replaced|done at|effectuée?|faite?s?|prochaine?|nächste|next|livraison|delivery|lieferung|rayon|umkreis|radius|distance|trajet|aller|trip|moteur échange|austauschmotor|neuer motor|new engine)(?![\p{L}])/gu;
const DISTANCE_SUFFIX = /^\s*(de |du |des |d'ici|von |from |away|entfernt|vom |zum |to |jusqu|\/h|h\b|\/100|par jour|pro tag|a day|per day|à la charge|de route)/u;

const PLAUSIBLE_MAX = 1_500_000;

function toMileage(hundredths: number, unit: string): MileageValue | undefined {
  if (hundredths % 100 !== 0 && !unit.startsWith("t")) return undefined;
  let amount = hundredths / 100;
  let declaredUnit: "km" | "mi" = "km";
  if (unit.startsWith("t")) {
    amount = Math.round(amount * 1000);
  } else if (unit.startsWith("mi") || unit === "meilen") {
    declaredUnit = "mi";
  }
  if (!Number.isInteger(amount) || amount < 0) return undefined;
  const km = declaredUnit === "mi" ? Math.round(amount * MILES_TO_KM) : amount;
  if (km > PLAUSIBLE_MAX) return undefined;
  return Object.freeze({ km, declared: Object.freeze({ amount, unit: declaredUnit }) });
}

/** Two mentions within 1 % (e.g. "85 000 km / 52 800 miles") declare the same odometer reading. */
function mergeEquivalent(candidates: Candidate<MileageValue>[]): Candidate<MileageValue>[] {
  const keys: { km: number; key: string }[] = [];
  return candidates.map((candidate) => {
    const existing = keys.find((item) => Math.abs(item.km - candidate.value.km) <= Math.max(1, item.km * 0.01));
    if (existing) return { ...candidate, key: existing.key };
    keys.push({ km: candidate.value.km, key: candidate.key });
    return candidate;
  });
}

export function extractMileage(context: TextContext): Decision<MileageValue> {
  const { folded } = context;
  const candidates: Candidate<MileageValue>[] = [];
  for (const match of folded.matchAll(NUMBER)) {
    const start = match.index;
    const numberEnd = start + match[0].length;
    const unit = UNIT.exec(folded.slice(numberEnd, numberEnd + 16));
    const prefix = clausePrefix(context, start, 60);
    const labeledNumber = unit ? null : LABELED_NUMBER.exec(prefix.text);
    if (!unit && !labeledNumber) continue;
    if (folded[start - 1] === "/" || folded.slice(Math.max(0, start - 2), start) === "/ ") continue;
    const end = unit ? numberEnd + unit[0].length : numberEnd;
    if (DISTANCE_SUFFIX.test(folded.slice(end, end + 16))) continue;
    if (unit && /^\s?km\/h/u.test(folded.slice(numberEnd, numberEnd + 6))) continue;
    const hundredths = parseLocaleNumberHundredths(match[0]);
    if (hundredths === undefined) continue;
    const value = toMileage(hundredths, unit ? unit[1]!.replace(/\s/gu, "") : "km");
    if (value === undefined) continue;
    const classified = labeledNumber
      ? { excluded: false, labelStart: prefix.start + labeledNumber.index }
      : classifyPrefix(prefix, LABEL, EXCLUSION);
    if (classified.excluded) continue;
    // Small unlabeled readings are usually distances ("à 5 km", "10 km d'autonomie").
    if (classified.labelStart === undefined && value.km < 1_000 && value.km !== 0) continue;
    candidates.push({
      value,
      key: `km:${value.km}`,
      start,
      end,
      ...(classified.labelStart === undefined ? {} : { labelStart: classified.labelStart }),
    });
  }
  const eligible = mergeEquivalent(admitted(context, "mileage", candidates));
  return context.admit === undefined ? decideAll(context, eligible) : decide(context, eligible);
}
