import { parseStrictJson } from "./strict-json.ts";

type EnvelopeRead =
  | { readonly kind: "object"; readonly value: Record<string, unknown> }
  | { readonly kind: "future" }
  | { readonly kind: "corrupt" };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Only scan a bounded, well-formed JSON object. JSON.parse alone loses earlier
// declarations of the same key. Quoted values and nested keys are not members of the root.
function declaresFutureVersion(source: string, supportedVersion: number): boolean {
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
      if (member && Number(member[1]) > supportedVersion && JSON.parse(text) === "schemaVersion") return true;
    }
  }
  return false;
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
      if (typeof value.schemaVersion === "number" && value.schemaVersion > supportedVersion) return { kind: "future" };
      return { kind: "object", value };
    } catch {
      // Strict parsing rejects duplicates and reserved keys, including those in newer formats.
    }
  }

  try {
    if (isObject(JSON.parse(source)) && declaresFutureVersion(source, supportedVersion)) return { kind: "future" };
  } catch {
    // Malformed JSON within the inspection budget remains explicitly recoverable.
  }
  return { kind: "corrupt" };
}
