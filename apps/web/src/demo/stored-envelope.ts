import { parseStrictJson } from "./strict-json.ts";

type EnvelopeRead =
  | { readonly kind: "object"; readonly value: Record<string, unknown> }
  | { readonly kind: "future" }
  | { readonly kind: "corrupt" };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type VersionKind = "supported" | "future" | "corrupt";

function classifyVersion(literal: string, supportedVersion: number): VersionKind {
  const rounded = Number(literal);
  if (rounded > supportedVersion) return "future";
  if (!Number.isInteger(rounded) || rounded < 1) return "corrupt";
  if (literal === String(rounded)) return "supported";

  // A fractional literal may round to a supported integer. Locate its decimal
  // point in the original digits, without expanding an exponent or losing a digit.
  const [mantissa = "", exponent = "0"] = literal.toLowerCase().split("e");
  const [whole = "", fraction = ""] = mantissa.split(".");
  const digits = whole + fraction;
  const point = whole.length + Number(exponent);
  if (point >= digits.length || !/[1-9]/u.test(digits.slice(Math.max(point, 0)))) return "supported";
  const integerPart = point > 0 ? Number(digits.slice(0, point)) : 0;
  return integerPart === supportedVersion ? "future" : "corrupt";
}

// Only scan a bounded, well-formed JSON object. JSON.parse alone loses earlier
// declarations of the same key. Quoted values and nested keys are not members of the root.
function* rootVersionKinds(source: string, supportedVersion: number): Generator<VersionKind> {
  const stringsAndDelimiters = /"(?:[^"\\]|\\.)*"|[{}[\]]/gu;
  const numericMember = /\s*:\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/uy;
  let depth = 0;
  for (const token of source.matchAll(stringsAndDelimiters)) {
    const text = token[0];
    if (text === "{" || text === "[") depth++;
    else if (text === "}" || text === "]") depth--;
    else if (depth === 1) {
      numericMember.lastIndex = token.index + text.length;
      const member = numericMember.exec(source);
      if (member?.[1] && JSON.parse(text) === "schemaVersion") yield classifyVersion(member[1], supportedVersion);
    }
  }
}

export function readStoredEnvelope(source: string, supportedVersion: number, admissionBytes: number, inspectionBytes = 65_536): EnvelopeRead {
  // UTF-16 length is a lower bound on UTF-8 bytes. Avoid encoding unbounded input.
  if (source.length > inspectionBytes) return { kind: "future" };
  const byteLength = new TextEncoder().encode(source).byteLength;
  if (byteLength > inspectionBytes) return { kind: "future" };

  if (byteLength <= admissionBytes) {
    try {
      const value: unknown = parseStrictJson(source);
      if (!isObject(value)) return { kind: "corrupt" };
      // Strict parsing has already rejected duplicate keys, so only one declaration is possible.
      const kind = rootVersionKinds(source, supportedVersion).next().value;
      if (kind === "future") return { kind };
      if (kind !== "supported") return { kind: "corrupt" };
      return { kind: "object", value };
    } catch {
      // Strict parsing rejects duplicates and reserved keys, including those in newer formats.
    }
  }

  try {
    if (isObject(JSON.parse(source))) {
      for (const kind of rootVersionKinds(source, supportedVersion)) {
        if (kind === "future") return { kind };
      }
    }
  } catch {
    // Malformed JSON within the inspection budget remains explicitly recoverable.
  }
  return { kind: "corrupt" };
}
