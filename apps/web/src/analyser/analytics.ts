/**
 * Analyser events: a closed vocabulary with no listing text, value or URL.
 * The default sink discards them; no collection endpoint exists.
 */
export type AnalyserEventName = "analysis_completed" | "value_corrected" | "comparison_added" | "comparison_removed" | "questions_copied" | "storage_failed";
export type AnalyserOutcome = "success" | "partial" | "empty" | "too_long" | "error";
export interface AnalyserEvent { readonly eventName: AnalyserEventName; readonly outcome: AnalyserOutcome }
export type AnalyserSink = (event: AnalyserEvent) => void;

const EVENT_NAMES = new Set<AnalyserEventName>(["analysis_completed", "value_corrected", "comparison_added", "comparison_removed", "questions_copied", "storage_failed"]);
const OUTCOMES = new Set<AnalyserOutcome>(["success", "partial", "empty", "too_long", "error"]);

export function parseAnalyserEvent(input: unknown): AnalyserEvent | undefined {
  if (typeof input !== "object" || input === null || Array.isArray(input) || Object.getPrototypeOf(input) !== Object.prototype) return undefined;
  const keys = Object.keys(input).sort().join();
  if (keys !== "eventName,outcome") return undefined;
  const { eventName, outcome } = input as Record<string, unknown>;
  if (!EVENT_NAMES.has(eventName as AnalyserEventName) || !OUTCOMES.has(outcome as AnalyserOutcome)) return undefined;
  if (eventName === "analysis_completed" ? outcome === "error" : outcome !== "success" && outcome !== "error") return undefined;
  return Object.freeze({ eventName: eventName as AnalyserEventName, outcome: outcome as AnalyserOutcome });
}

export function recordAnalyserEvent(input: unknown, sink: AnalyserSink = () => {}): boolean {
  const event = parseAnalyserEvent(input);
  if (event === undefined) return false;
  try { sink(event); } catch { /* analytics never blocks the buyer */ }
  return true;
}
