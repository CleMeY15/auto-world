import { admitted, candidateEvidence, dedupeEvidence, groupByKey, type Candidate, type Decision } from "./candidates.js";
import { clausePrefix, lastMatch, type TextContext } from "./text.js";
import type { ListingEvidence, PowerUnit, PowerValue } from "./types.js";

export const KW_PER_CH = 0.73549875;
export const KW_PER_HP = 0.745699872;

const POWER = /(?<![\p{N}.,])(\d{2,4})\s?(kw|ch din|ch|chevaux din|chevaux|cv din|ps|bhp|hp)(?![\p{L}])/gu;
const EXCLUSION = /(?<![\p{L}])(charge|recharge|chargeur|borne|wallbox|laden|ladeleistung|lader|ladegerät|charging|charger|dc|ac|fiscale?s?|fiscaux|steuer|puissance fiscale|onduleur|panneaux|solaire|chauffage|heizung|heater|sono|audio|watts?|ampli)(?![\p{L}])/gu;
const FISCAL_SUFFIX = /^\s*(fiscaux|fiscal|fiscale|de charge|charging|charge)/u;

const RANGE: Readonly<Record<PowerUnit, readonly [number, number]>> = { kW: [20, 1_200], ch: [20, 1_600], hp: [20, 1_600] };

function unitOf(token: string): PowerUnit {
  if (token === "kw") return "kW";
  if (token === "hp" || token === "bhp") return "hp";
  return "ch";
}

function toKw(amount: number, unit: PowerUnit): number {
  if (unit === "kW") return amount;
  return amount * (unit === "ch" ? KW_PER_CH : KW_PER_HP);
}

/** kW and ch/hp of the same engine agree within 4 % (rounding in listings). */
function compatible(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(3, Math.max(a, b) * 0.04);
}

export interface PowerExtraction {
  readonly decision: Decision<PowerValue>;
  readonly mismatch?: { readonly kw: number; readonly ch: number; readonly unit: PowerUnit; readonly evidence: readonly ListingEvidence[] };
}

export function extractPower(context: TextContext): PowerExtraction {
  const candidates: Candidate<{ readonly amount: number; readonly unit: PowerUnit }>[] = [];
  for (const match of context.folded.matchAll(POWER)) {
    const start = match.index;
    const end = start + match[0].length;
    if (FISCAL_SUFFIX.test(context.folded.slice(end, end + 14))) continue;
    if (lastMatch(clausePrefix(context, start, 30).text, EXCLUSION)) continue;
    const unit = unitOf(match[2]!.split(" ")[0]! === "chevaux" ? "ch" : match[2]!.split(" ")[0]!);
    const amount = Number(match[1]);
    const [minimum, maximum] = RANGE[unit];
    if (amount < minimum || amount > maximum) continue;
    candidates.push({ value: { amount, unit }, key: `${unit}:${amount}`, start, end });
  }
  const mentions = admitted(context, "power", candidates);
  // A second unit immediately beside a labeled power expresses the same specification.
  if (context.admit !== undefined) {
    for (const mention of [...mentions]) {
      const pair = candidates.find((candidate) => candidate.start > mention.end && candidate.start - mention.end <= 6
        && candidate.value.unit !== mention.value.unit && /^[\s(/]+$/u.test(context.folded.slice(mention.end, candidate.start)));
      if (pair && !mentions.some((item) => item.start === pair.start)) mentions.push(pair);
    }
  }
  if (mentions.length === 0) return { decision: { status: "none" } };
  const kwMentions = mentions.filter((mention) => mention.value.unit === "kW");
  const otherMentions = mentions.filter((mention) => mention.value.unit !== "kW");
  const kwGroups = groupByKey(kwMentions);
  const otherGroups = groupByKey(otherMentions);
  // Different values in the same unit: the engine power is not established.
  if (kwGroups.length > 1 || otherGroups.length > 1) {
    const groups = kwGroups.length > 1 ? kwGroups : otherGroups;
    return { decision: { status: "conflicting", groups: groups.map((group) => group.map((item) => ({ ...item, value: toPowerValue([item.value]) }))) } };
  }
  const declared = [kwGroups[0]?.[0]?.value, otherGroups[0]?.[0]?.value].filter((item) => item !== undefined);
  const spans = dedupeEvidence(mentions.map((mention) => candidateEvidence(context, mention)));
  if (declared.length === 2) {
    const kw = declared[0]!.amount;
    const other = declared[1]!;
    if (!compatible(kw, toKw(other.amount, other.unit))) {
      return { decision: { status: "conflicting", groups: mentions.map((item) => [{ ...item, value: toPowerValue([item.value]) }]) }, mismatch: { kw, ch: other.amount, unit: other.unit, evidence: spans } };
    }
  }
  return { decision: { status: "value", value: toPowerValue(declared), evidence: spans } };
}

function toPowerValue(declared: readonly { readonly amount: number; readonly unit: PowerUnit }[]): PowerValue {
  const reference = declared.find((item) => item.unit === "kW") ?? declared[0]!;
  return Object.freeze({
    kw: Math.round(toKw(reference.amount, reference.unit)),
    declared: Object.freeze(declared.map((item) => Object.freeze({ amount: item.amount, unit: item.unit }))),
  });
}
