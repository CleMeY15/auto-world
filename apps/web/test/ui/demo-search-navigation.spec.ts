import { expect, test } from "@playwright/test";
import { fulfillJson, mockDemoCatalog, v2Envelope, v2Error, v2Response, v3Envelope } from "./demo-v2-fixtures";

for (const scenario of ["V2", "V3", "V2 late error after Back"] as const) {
  test(`${scenario} search yields to Saved and the next keyboard search works`, async ({ page }) => {
    const keyword = scenario === "V3";
    const backBeforeResponse = scenario === "V2 late error after Back";
    const endpoint = `**/api/demo/v${keyword ? 3 : 2}/search`;
    const envelope = keyword ? v3Envelope : v2Envelope;
    await mockDemoCatalog(page);

    // Deliver the held HTTP response even if the application cancels the request.
    await page.addInitScript(() => {
      const fetch = window.fetch.bind(window);
      window.fetch = (input, init) => typeof input === "string" && /^\/api\/demo\/v[23]\/search$/u.test(input)
        ? fetch(input, { ...init, signal: null })
        : fetch(input, init);
    });
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let calls = 0;
    await page.route(endpoint, async (route) => {
      if (++calls === 1) {
        await held;
        if (backBeforeResponse) return fulfillJson(route, v2Error("read_unavailable"), 503);
      }
      return fulfillJson(route, envelope(v2Response([], { dataAsOf: new Date(Date.now() - 1000).toISOString() })));
    });

    await page.goto("/demo");
    await expect(page.locator("main")).toHaveAttribute("data-demo-hydrated", "true");
    const openSaved = page.getByRole("button", { name: "Enregistrés", exact: true });
    if (backBeforeResponse) {
      await openSaved.click();
      await page.getByRole("button", { name: "Retour à la recherche" }).click();
    }
    if (keyword) await page.getByLabel("Recherche par mots").fill("Alpha");
    const submit = page.getByRole("button", { name: "Rechercher", exact: true });
    await submit.click();
    await expect.poll(() => calls).toBe(1);
    const finished = page.waitForEvent("requestfinished", (request) => request.url().endsWith("/search"));
    if (backBeforeResponse) await page.goBack();
    else await openSaved.press("Enter");
    const saved = page.getByRole("heading", { name: "Mes listes" });
    await expect(saved).toBeFocused();
    const historyLength = await page.evaluate(() => history.length);
    if (backBeforeResponse) {
      await page.goForward();
      await expect(submit).toBeEnabled();
    }
    release();
    await finished;
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

    if (!backBeforeResponse) {
      await expect(page).toHaveURL(/#saved$/u);
      await expect(saved).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Retour à la recherche" })).toBeFocused();
      await page.goBack();
    }
    await expect(page).toHaveURL(backBeforeResponse ? /#search$/u : /\/demo$/u);
    await expect(page.getByRole("heading", { name: "Explorer la démo" })).toBeFocused();
    expect(await page.evaluate(() => history.length)).toBe(historyLength);
    await expect(page.getByText("Recherche indisponible", { exact: true })).toHaveCount(0);
    await submit.press("Enter");
    await expect(page.getByText("Aucun résultat synthétique", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Résultats de la démo" })).toBeFocused();
    expect(calls).toBe(2);
  });
}
