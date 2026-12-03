import http from "node:http";
import { mock } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import next from "next";
import { chromium, webkit, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { makeCatalogueRows, modelsByBrand, filterOptions } from "./fixtures/private-catalog.mjs";

const rows = ["00000000","00000001"].map((id, i) => ({
  offer_price_history: true, source_listing_id: "lp-" + id, original_url: `https://www.leparking.fr/tools/${id}/0/L/P.html`,
  detail_url: `https://www.leparking.fr/voiture-occasion-detail/fiche-synthetique/${id}.html`,
  title: i ? "Renault Zoé" : "Peugeot 208 Allure", brand: i ? "Renault" : "Peugeot", model: i ? "Zoé" : "208",
  version: i ? null : "Allure", fuel: "Électrique", gearbox: "Automatique", price_amount_minor: i ? null : 1890000,
  old_price_minor: 1990000, year: 2022, mileage_km: 24500, sponsored: !i, color: "Bleu",
  country_name: "France", region: "Occitanie", postal_code: "31000", body: "Citadine", engine: "100 kW",
  first_seen: "2026-12-02T00:00:00Z", published_on: "2026-12-01", seller_site: i ? "<img src=x onerror=alert(1)>" : "Garage <Témoin>", observed_at: "2026-12-03T00:00:00Z",
  images: i ? [] : ["https://cloud.leparking.fr/synthetique.svg"],
}));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
<rect width="640" height="420" fill="#d9e3e9"/><rect y="270" width="640" height="150" fill="#b9c9cd"/>
<path d="M92 232l40-21 52-56q12-12 37-12h122q21 0 42 17l59 48 69 14q20 4 22 22l2 28H93z" fill="#35637a"/>
<path d="M201 159h66v49h-111zm80 0h61l59 49H281z" fill="#bfd7de"/>
<g fill="#273640"><circle cx="175" cy="266" r="37"/><circle cx="449" cy="266" r="37"/></g>
<g fill="#acbdc4"><circle cx="175" cy="266" r="18"/><circle cx="449" cy="266" r="18"/></g></svg>`;
const dir = await mkdtemp(join(tmpdir(), "parking-browser-"));
const socket = join(dir, "reader.sock");
let failed = false;
let holdPresence = false;
let presenceRequests = 0;
const realNow = Date.now;
let elapsed = 0;
const clock = mock.method(Date, "now", () => realNow() + elapsed);
const reader = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const leboncoin = makeCatalogueRows()[0];
  if (url.pathname === "/internal/catalog/" + leboncoin.source_listing_id) return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(leboncoin));
  if (url.pathname === "/internal/catalog") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
    dataset: "autoworld/leboncoin", brands: Object.keys(modelsByBrand), modelsByBrand, filterOptions, items: [leboncoin], next_cursor: null,
  }));
  if (url.pathname === "/internal/leparking/presence") presenceRequests++;
  if (failed) return res.writeHead(503).end();
  if (holdPresence && url.pathname === "/internal/leparking/presence") return;
  if (url.pathname === "/internal/leparking/presence") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ present: true }));
  const selected = rows.filter(row => (!url.searchParams.has("after") || row.source_listing_id > url.searchParams.get("after"))
    && ["brand","model","body"].every(key => !url.searchParams.get(key) || row[key] === url.searchParams.get(key))
    && (!url.searchParams.has("q") || row.title.includes(url.searchParams.get("q"))));
  const size = Number(url.searchParams.get("limit"));
  const body = url.pathname === "/internal/leparking"
    ? { dataset: "autoworld/leparking", brands: ["Peugeot","Renault"], modelsByBrand: { Peugeot: ["208"], Renault: ["Zoé"] },
      filterOptions: { fuel: ["Électrique"], gearbox: ["Automatique"], body: ["Citadine"], color: ["Bleu"], upholstery: [] },
      items: selected.slice(0, size), next_cursor: selected.length > size ? selected[size - 1].source_listing_id : null }
    : rows.find(item => url.pathname === "/internal/leparking/" + item.source_listing_id);
  if (!body) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
});
await new Promise(resolve => reader.listen(socket, resolve));
const get = http.get;
const transport = mock.method(http, "get", (options, ...args) =>
  get(options.socketPath === "/run/aw-private-catalog/reader.sock" ? { ...options, socketPath: socket } : options, ...args));
process.env.AUTOFIND_PRIVATE_CATALOG = "1";
const app = next({ dir: fileURLToPath(new URL("../", import.meta.url)), dev: false });
await app.prepare();
const handle = app.getRequestHandler();
const server = http.createServer((req, res) => {
  req.headers["x-aw-favorites-scope"] = "a".repeat(64);
  return handle(req, res);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      for (const width of [390,1440]) {
        const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 960 }, locale: "fr-FR" });
        if (engine === chromium) await context.addInitScript(() => {
          globalThis.parkingPaint = { cls: 0, lcp: 0 };
          new globalThis.PerformanceObserver(list => {
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) globalThis.parkingPaint.cls += entry.value;
          }).observe({ type: "layout-shift", buffered: true });
          new globalThis.PerformanceObserver(list => {
            for (const entry of list.getEntries()) globalThis.parkingPaint.lcp = entry.startTime;
          }).observe({ type: "largest-contentful-paint", buffered: true });
        });
        const page = await context.newPage();
        await page.route("**/*", route => {
          if (route.request().url().startsWith(base + "/")) return route.continue();
          if (route.request().url() === rows[0].images[0]) return route.fulfill({ contentType: "image/svg+xml", body: svg });
          return route.abort();
        });
        async function capture(name) {
          assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), true);
          const audit = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
          assert.deepEqual(audit.violations.map(v => v.id), []);
          if (engine !== chromium) return;
          const paint = await page.evaluate(() => globalThis.parkingPaint);
          assert.ok(paint.cls <= 0.1 && paint.lcp > 0 && paint.lcp < 2500, JSON.stringify(paint));
          console.log(name, width, paint);
          await page.screenshot({ fullPage: true, path: join(dir, width + "-" + name + ".png") });
        }
        elapsed += 31_000;
        holdPresence = true;
        await page.goto(base + "/catalogue?html=1", { timeout: 3500 });
        await expect(page.locator('[data-catalog-dataset="autoworld/leboncoin"] li')).toHaveCount(1);
        await expect(page.getByRole("link", { name: "Consulter Le Parking" })).toHaveCount(0);
        holdPresence = false;
        await page.goto(base + "/catalogue");
        await expect(page.getByRole("link", { name: "Consulter Le Parking" })).toBeVisible();
        const probes = presenceRequests;
        await page.goto(base + "/catalogue?html=1");
        await expect(page.getByRole("link", { name: "Consulter Le Parking" })).toBeVisible();
        assert.equal(presenceRequests, probes);
        await page.goto(base + "/catalogue?source=leparking&limit=1");
        await page.getByRole("link", { name: "Page suivante" }).click();
        await expect(page.locator("#catalogue-results li")).toHaveCount(1);
        await expect(page.locator("#catalogue-results")).toContainText("Renault Zoé");
        await page.locator("#catalogue-recherche").fill("208");
        await page.locator("#catalogue-recherche").press("Enter");
        await expect(page.locator("#catalogue-results")).toContainText("Peugeot 208");
        await expect(page.locator("#catalogue-results li")).toHaveCount(1);
        const response = await page.goto(base + "/catalogue?source=leparking");
        assert.match(response.headers()["content-security-policy"], /https:\/\/cloud\.leparking\.fr/);
        const first = page.getByRole("link", { name: /Peugeot 208 Allure/ });
        await expect(first).toHaveAttribute("href", /\/catalogue\/1\?source=leparking/);
        await expect(page.locator("#catalogue-results")).toContainText("31000 · Occitanie · France");
        await expect(page.locator('[name="upholstery"], [name="doors"], [name="seatsMin"], [name="firstOwner"], [name="serviceBook"], [name="inspectionValid"]')).toHaveCount(0);
        await capture("liste");
        await page.locator("#catalogue-brand").selectOption("Renault");
        await page.locator("#catalogue-model").selectOption("Zoé");
        await page.locator(".catalogue-filters > summary").click();
        await page.getByLabel("Carrosserie", { exact: true }).selectOption("Citadine");
        await page.getByRole("button", { name: "Appliquer les filtres" }).click();
        await expect(page).toHaveURL(/body=Citadine/);
        assert.equal(new URL(page.url()).searchParams.get("source"), "leparking");
        await expect(page.locator("#catalogue-results li")).toHaveCount(1);
        await expect(page.locator("#catalogue-results")).toContainText("Renault Zoé");
        await page.goto(base + "/catalogue?source=leparking");
        const choices = page.getByRole("checkbox", { name: /^Comparer ·/ });
        await choices.nth(0).check();
        await choices.nth(1).check();
        await page.getByRole("button", { name: "Comparer les offres" }).click();
        const compared = page.locator('[data-comparison-source="lp-00000000"]');
        await expect(compared).toHaveAccessibleName(/Voir l’annonce d’origine \(via Le Parking\).*Le Parking · N° 00000000/);
        await expect(compared).toHaveAttribute("href", rows[0].original_url);
        await expect(compared).toHaveAttribute("rel", "noopener noreferrer nofollow");
        await page.goto(base + "/catalogue?source=leparking");
        let historyPosts = 0;
        page.on("request", req => {
          if (req.method() === "POST" && req.url().endsWith("/catalogue/historique/lecture")) historyPosts++;
        });
        await first.press("Enter");
        const origin = page.getByRole("link", { name: /Voir l'annonce d'origine · Garage <Témoin>/ });
        await expect(origin).toHaveAttribute("href", rows[0].original_url);
        await expect(page.getByRole("link", { name: "Fiche Le Parking" })).toHaveAttribute("href", rows[0].detail_url);
        for (const link of await page.locator('a[href^="https://"]').all()) {
          await expect(link).toHaveAttribute("target", "_blank");
          await expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
          await expect(link).toHaveAccessibleName(/nouvel onglet/);
        }
        await expect(page.locator("del")).toBeVisible();
        await page.locator(".catalogue-photo-frame img").evaluate(image => image.decode());
        await expect(page.locator('time[datetime="2026-12-01"]')).toHaveText("1 décembre 2026");
        await expect(page.locator('time[datetime="2026-12-02T00:00:00Z"]')).toHaveText("2 décembre 2026");
        await capture("photo");
        await expect(page.locator(".offer-history")).toHaveCount(0);
        assert.equal(historyPosts, 0);
        const invalidHistory = await context.request.post(base + "/catalogue/historique/lecture", {
          data: { scope: "a".repeat(64), id: rows[0].source_listing_id },
        });
        assert.equal(invalidHistory.status(), 400);
        await page.getByRole("button", { name: /Favori · Peugeot/ }).click();
        await expect(page.getByRole("button", { name: /Favori · Peugeot/ })).toHaveAttribute("aria-pressed", "true");
        await page.getByRole("link", { name: "Annonce suivante" }).click();
        await expect(page.getByText("Aucune photo disponible")).toBeVisible();
        await expect(page.getByText("<img src=x onerror=alert(1)>", { exact: true })).toBeVisible();
        await expect(page.locator("img[onerror]")).toHaveCount(0);
        await capture("sans-photo");
        await expect(page.getByText("Prix non renseigné")).toBeVisible();
        await page.getByRole("button", { name: /Favori · Renault/ }).click();
        await expect(page.getByRole("button", { name: /Favori · Renault/ })).toHaveAttribute("aria-pressed", "true");
        const detail = page.url();
        await page.goto(base + "/catalogue/favoris");
        for (const name of ["Peugeot", "Renault"]) await page.getByRole("checkbox", { name: new RegExp("Comparer · " + name) }).check();
        await page.getByRole("button", { name: "Comparer", exact: true }).click();
        await expect(page.getByRole("table")).toContainText("Le Parking · N° 00000001");
        await page.goto(detail);
        elapsed += 31_000;
        failed = true;
        assert.equal((await page.reload()).status(), 503);
        await expect(page.getByRole("heading", { name: "Annonce indisponible" })).toBeVisible();
        await capture("erreur");
        assert.equal((await page.goto(base + "/catalogue?source=leparking")).status(), 200);
        await expect(page.getByText("Le catalogue est momentanément indisponible.")).toBeVisible();
        await page.goto(base + "/catalogue?html=1");
        await expect(page.locator('[data-catalog-dataset="autoworld/leboncoin"] li')).toHaveCount(1);
        await expect(page.getByRole("link", { name: "Consulter Le Parking" })).toHaveCount(0);
        failed = false;
        await page.goto(base + "/catalogue/favoris?comparer=" + makeCatalogueRows()[0].source_listing_id + ",lp-00000000");
        await expect(page.getByRole("table", { name: "Caractéristiques publiées" })).toContainText("Peugeot 208 Allure");
        await context.close();
        console.log(engine.name(), width, "liste, photo, sans photo, erreur OK");
      }
    } finally { await browser.close(); }
  }
} catch (error) {
  process.exitCode = 1;
  console.error(error);
} finally {
  server.closeAllConnections();
  reader.closeAllConnections();
  clock.mock.restore();
  transport.mock.restore();
  await Promise.all([new Promise(resolve => server.close(resolve)), new Promise(resolve => reader.close(resolve)), app.close()]);
  await rm(dir, { recursive: true, force: true });
}
