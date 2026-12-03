/**
 * Display flag for the /analyser route (TASK-0209). Read on the server at request time.
 * AUTO_WORLD_LISTING_COPILOT=0 hides the route and its entry points; any other value shows them.
 */
export function listingCopilotEnabled(environment: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return environment.AUTO_WORLD_LISTING_COPILOT !== "0";
}
