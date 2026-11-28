import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { mockDemoCatalog } from "./demo-v2-fixtures";

const route = "/demo/mise-plafond";

for (const [width, height] of [[390, 844], [1280, 800]] as const) {
  test(`mise plafond au clavier, ${width}px`, async ({ page, context }, info) => {
    await page.setViewportSize({ width, height });
    await mockDemoCatalog(page);
    await page.goto("/demo");
    const entry = page.getByRole("navigation", { name: "Outils" }).getByRole("link", { name: "Mise plafond" });
    await entry.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(route);
    const result = page.getByRole("status");
    await expect(result).toContainText("10 000 USD");
    await expect(result).toContainText("10 000 EUR");
    await expect(page.getByText(/Au palier suivant/u)).toContainText("10 094,50 EUR");
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const shot = info.outputPath("lot-" + width + ".png");
    await page.screenshot({ fullPage: true, path: shot });
    await info.attach("lot-" + width, { path: shot, contentType: "image/png" });
    const audit = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(audit.violations.map(v => v.id)).toEqual([]);

    const requests: string[] = [];
    page.on("request", r => requests.push(r.url()));
    const storage = () => page.evaluate(() => [JSON.stringify(localStorage), JSON.stringify(sessionStorage)]);
    const before = await storage();
    await context.setOffline(true);
    await page.getByLabel("Budget tout compris (EUR)").focus();
    await page.keyboard.press("Tab");
    const transport = page.getByLabel("Transport (EUR)");
    await expect(transport).toBeFocused();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await expect(transport).toHaveAttribute("aria-invalid", "true");
    await expect(result).toContainText("À vérifier : Transport");
    await expect(page.getByText(/Au palier suivant/u)).toHaveCount(0);
    await page.keyboard.type("x");
    await expect(page.getByText(/Utilisez 1 à 12 chiffres/u)).toBeVisible();
    await page.keyboard.press("Backspace");
    await page.keyboard.type("0");
    await expect(result).toContainText("10 300 USD");
    for (const label of ["Assurance (EUR)", "Importation (EUR)", "Immatriculation (EUR)"]) {
      await page.keyboard.press("Tab");
      await expect(page.getByLabel(label)).toBeFocused();
    }
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Mise plafond du lot" })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.locator("details")).toHaveJSProperty("open", true);
    const budget = page.getByLabel("Budget tout compris (EUR)");
    await budget.fill("0");
    await expect(result).toContainText("Budget insuffisant");
    await expect(result).toContainText("344,50 EUR");
    await expect(page.getByText(/Au palier suivant/u)).toHaveCount(0);
    expect(await storage()).toEqual(before);
    expect(requests).toEqual([]);
    await context.setOffline(false);
    await page.reload();
    await expect(transport).toHaveValue("300");
  });
}

test("le budget reste en lecture seule jusqu’au premier calcul interactif", async ({ page }) => {
  const scripts = Promise.withResolvers<void>();
  await page.route("**/*", async request => {
    if (request.request().resourceType() === "script") await scripts.promise;
    await request.continue();
  });
  const budget = page.getByLabel("Budget tout compris (EUR)");
  const result = page.getByRole("status");
  try {
    await page.goto(route, { waitUntil: "commit" });
    await expect(budget).toBeVisible();
    await expect(budget).toHaveJSProperty("readOnly", true);
    await expect(page.getByText(/Exemple en lecture seule/u)).toBeVisible();
    await budget.focus();
    await budget.press("ControlOrMeta+a");
    await budget.press("0");
    await expect(budget).toHaveValue("10000");
    await expect(result).toContainText("10 000 USD");
  } finally {
    scripts.resolve();
  }
  await expect(budget).toBeEditable();
  await expect(budget).toBeFocused();
  await budget.fill("0");
  await expect(result).toContainText("Budget insuffisant");
  await expect(page.getByText(/Au palier suivant/u)).toHaveCount(0);
});

test("outil fermé lorsque la démo est désactivée", async ({ page }, info) => {
  const origin = String(info.config.metadata.demoDisabledBaseURL);
  await page.goto(origin + "/demo");
  await expect(page.getByRole("link", { name: "Mise plafond" })).toHaveCount(0);
  expect((await page.goto(origin + route))?.status()).toBe(404);
});

test.describe("sans JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("l’exemple reste lisible et les champs inactifs sont masqués", async ({ page }) => {
    await page.goto(route);
    await expect(page.getByText(/Activez JavaScript/u)).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(page.getByRole("status")).toContainText("10 000 USD");
  });
});
