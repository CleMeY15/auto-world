// Exercise the production detail route with a loopback substitute for its private reader.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import http from "node:http";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium, webkit } from "@playwright/test";
import next from "next";
import AxeBuilder from "@axe-core/playwright";

const directory = new URL("../test-results/catalogue-history-guide/", import.meta.url);
await mkdir(directory, { recursive: true });
process.env.NODE_ENV = "production";
process.env.LEBONCOIN_CATALOGUE_ENABLED = "1"; // Exercise the reactivated catalogue with synthetic fixtures.
process.env.AUTOFIND_PRIVATE_CATALOG = "1";
const app = next({ dir: fileURLToPath(new URL("../", import.meta.url)), dev: false, hostname: "127.0.0.1" });
await app.prepare();
const handle = app.getRequestHandler();
const item = {
  source_listing_id: "100", source_label: "Leboncoin", source_url: "https://www.leboncoin.fr/ad/voitures/100",
  brand: "Peugeot", model: "208", year: 2022, price_amount_minor: 1950000, price_currency: "EUR",
  observed_at: "2026-11-22T12:00:00Z", mileage_km: 38700, images: [],
};
const server = http.createServer((req, res) => {
  if (req.url.startsWith("/internal/catalog/")) {
    if (req.url === "/internal/catalog/100") {
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(item));
    }
    return res.writeHead(req.url === "/internal/catalog/101" ? 404 : 503).end();
  }
  req.headers["x-aw-favorites-scope"] = "a".repeat(64);
  return handle(req, res);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
const get = http.get;
const reader = mock.method(http, "get", (options, ...args) => options.socketPath === "/run/aw-private-catalog/reader.sock"
  ? get(base + options.path, ...args) : get(options, ...args));

const criteria = "sort=price-asc&q=208&after=price-asc%7E100%7E99&limit=1&brand=Peugeot&html=1&trail=first";
const linkName = "Demander l’historique au vendeur · Guide HistoVec (nouvel onglet)";
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      for (const [size, viewport] of [["mobile", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 900 }]]) {
        const context = await browser.newContext({ viewport, reducedMotion: "reduce", javaScriptEnabled: size === "desktop" });
        context.setDefaultTimeout(8000);
        const external = [];
        await context.route("**/*", route => {
          if (new URL(route.request().url()).origin === base) return route.continue();
          external.push(route.request().url());
          return route.abort();
        });
        const page = await context.newPage();
        for (const favorites of [false, true]) {
          const original = base + "/catalogue/100?" + criteria + (favorites ? "&depuis=favoris" : "") + "#catalogue";
          await page.goto(original);
          const source = page.getByRole("link", { name: "Voir l’annonce sur Leboncoin" });
          const action = page.getByRole("link", { name: linkName, exact: true });
          await source.focus();
          await page.keyboard.press("Tab");
          assert.equal(await action.evaluate(el => el === globalThis.document.activeElement), true);
          assert.ok((await action.boundingBox()).height >= 44);
          assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), true);
          if (!favorites && size === "desktop") {
            const axe = await new AxeBuilder({ page }).include(".catalogue-detail-actions")
              .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
            assert.deepEqual(axe.violations.map(violation => violation.id), []);
          }
          if (!favorites && engine === chromium) {
            await page.screenshot({ path: fileURLToPath(new URL(size + ".png", directory)) });
          }
          const scroll = await page.evaluate(() => globalThis.scrollY);
          const [guide] = await Promise.all([context.waitForEvent("page"), page.keyboard.press("Enter")]);
          await guide.getByRole("heading", { name: "Demander un rapport HistoVec" }).waitFor();
          assert.equal(guide.url(), base + "/historique-vehicule");
          assert.deepEqual(await guide.evaluate(() => [globalThis.opener, globalThis.document.referrer]), [null, ""]);
          await guide.getByText("Exemple de message au vendeur", { exact: true }).click();
          await guide.getByText(/Bonjour, pourriez-vous/).waitFor();
          await guide.close();
          assert.equal(page.url(), original);
          assert.equal(await page.evaluate(() => globalThis.scrollY), scroll);
          const back = page.getByRole("link", { name: favorites ? "Retour aux favoris" : "Retour aux annonces" });
          assert.equal(await back.getAttribute("href"), (favorites ? "/catalogue/favoris?" : "/catalogue?") + criteria);
        }
        for (const [id, heading] of [["101", "Annonce ou page introuvable"], ["102", "Annonce indisponible"]]) {
          await page.goto(base + "/catalogue/" + id);
          if (size === "desktop") await page.getByRole("heading", { name: heading }).waitFor();
          assert.equal(await page.getByRole("link", { name: linkName }).count(), 0);
        }
        assert.deepEqual(external, []);
        await context.close();
        console.log(engine.name(), size, "OK");
      }
    } finally {
      await browser.close();
    }
  }
} catch (error) {
  process.exitCode = 1;
  console.error(error);
} finally {
  reader.mock.restore();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await app.close();
}
