import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { chromium, expect, webkit } from "@playwright/test";

const baseURL = process.env.TEST_URL;
const captures = process.env.PRIVATE_WEB_EVIDENCE;
if (captures) await mkdir(captures, { recursive: true });

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    for (const width of [390, 1280]) {
      for (const colorScheme of ["light", "dark"]) {
        const name = [engine.name(), width, colorScheme].join("-");
        const context = await browser.newContext({
          baseURL, ignoreHTTPSErrors: true, viewport: { width, height: 844 }, colorScheme,
        });
        const page = await context.newPage();
        const anonymous = await page.goto("/analyser");
        assert.equal(anonymous.status(), 401);
        assert.match(anonymous.headers()["cache-control"], /no-store/);
        await page.goto("/acces/connexion");
        await page.getByLabel("Identifiant").fill("invite");
        await page.getByLabel("Mot de passe").fill(process.env.TEST_PASSWORD);
        await page.getByRole("button", { name: "Se connecter" }).click();
        await expect(page).toHaveURL(baseURL + "/catalogue");
        await expect(page.getByText("Aucune annonce disponible")).toBeVisible();
        await expect(page.getByRole("link", { name: "Analyser une annonce" })).toHaveAttribute("href", "/analyser");
        const emptySearch = await context.newPage();
        await emptySearch.goto("/catalogue?q=Fictiva");
        const empty = emptySearch.locator(".catalogue-empty");
        await expect(empty.getByRole("heading")).toHaveText("Aucune annonce pour cette recherche");
        await expect(empty.getByRole("link", { name: "Analyser une annonce" })).toHaveAttribute("href", "/analyser");
        await emptySearch.close();
        if (captures && engine === chromium && colorScheme === "light") {
          await page.screenshot({ path: join(captures, "accueil-" + width + ".png") });
        }
        const [response] = await Promise.all([
          page.waitForResponse(r => r.url() === baseURL + "/analyser"),
          page.getByRole("link", { name: "Analyser une annonce" }).click(),
        ]);
        assert.equal(response.status(), 200);
        assert.match(response.headers()["cache-control"], /no-store/);
        assert.equal(response.headers()["content-security-policy"], "connect-src 'self'; img-src 'self' data:; form-action 'none'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'");
        for (const neighbor of ["/analyser/", "/analyser/fiche", "/analyser-suite"]) {
          assert.equal((await context.request.get(neighbor)).status(), 403, neighbor);
        }
        await page.waitForLoadState("networkidle");
        const requests = [];
        page.on("request", r => requests.push(r.url()));
        await page.getByLabel("Texte de l’annonce").fill("Fictiva Ondine essence 2018\nKilométrage : 86 400 km\nPrix : 12 900 €");
        await page.getByRole("button", { name: "Analyser l’annonce" }).click();
        await expect(page.locator("#analysis-title")).toHaveText("Fictiva Ondine");
        await page.getByRole("button", { name: "Ajouter à la comparaison" }).click();
        await expect(page.locator('#comparaison tr[data-row="price"] td').first()).toContainText("12 900 €");
        assert.deepEqual(requests, []);
        const audit = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        assert.deepEqual(audit.violations.map(v => v.id), []);
        assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
        if (captures) await page.screenshot({ path: join(captures, name + ".png"), fullPage: true });
        await page.reload();
        await expect(page.locator('#comparaison tr[data-row="price"] td').first()).toContainText("12 900 €");
        console.log(name, "PASS");
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}
