import { windowPath, type PageWindow } from "./reader.ts";

export function memberSearchPath(criteria: PageWindow): string {
  return windowPath({ ...criteria, limit: 20, after: undefined, trail: undefined, html: undefined });
}
