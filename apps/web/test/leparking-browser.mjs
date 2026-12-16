import { URLSearchParams } from "node:url";
import http from "node:http";
import { mock } from "node:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import countryCodes from "../src/catalogue/countries.json" with { type: "json" };
import next from "next";
import { chromium, webkit, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { checkPriceHistory } from "./leparking-history-browser.mjs";
import { makeCatalogueRows, modelsByBrand, filterOptions, historyFixture } from "./fixtures/private-catalog.mjs";

const rows = ["00000000","00000001","00000002"].map((id, i) => ({
  source_listing_id: "lp-" + id, original_url: `https://www.leparking.fr/tools/${id}/0/L/P.html`,
  detail_url: i ? null : `https://www.leparking.fr/voiture-occasion-detail/fiche-synthetique/${id}.html`,
  title: i ? "Renault Zoé" : "Peugeot 208 Allure", brand: i ? "Renault" : "Peugeot", model: i ? "Zoé" : "208",
  version: i ? null : "Allure", fuel: "Électrique", gearbox: "Automatique", price_amount_minor: i ? null : 1890000,
  old_price_minor: 1990000, year: 2022, mileage_km: 24500, sponsored: !i, color: "Bleu",
  country: ["FR", "DE", null][i], region: i ? null : "Occitanie", postal_code: i ? null : "31000", body: "Citadine", engine: "100 kW",
  first_seen: "2026-12-02T00:00:00Z", published_on: "2026-12-01", seller_site: i ? "<img src=x onerror=alert(1)>" : "Garage <Témoin>", observed_at: "2026-12-03T00:00:00Z",
  images: i === 1 ? [] : ["https://cloud.leparking.fr/synthetique.svg", "https://img.leparking.fr/deux.svg"],
}));
Object.assign(rows[2], { title: "Renault Clio", model: "Clio" });
const internationalRows = countryCodes.slice(0, 40).flatMap((country, index) =>
  Array.from({ length: index + 1 }, (_, n) => ({ ...rows[0], country, title: "International",
    source_listing_id: "lp-" + (1000 + index * 40 + n).toString().padStart(8, "0") })));
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
<rect width="640" height="420" fill="#d9e3e9"/><rect y="270" width="640" height="150" fill="#b9c9cd"/>
<path d="M92 232l40-21 52-56q12-12 37-12h122q21 0 42 17l59 48 69 14q20 4 22 22l2 28H93z" fill="#35637a"/>
<path d="M201 159h66v49h-111zm80 0h61l59 49H281z" fill="#bfd7de"/>
<g fill="#273640"><circle cx="175" cy="266" r="37"/><circle cx="449" cy="266" r="37"/></g>
<g fill="#acbdc4"><circle cx="175" cy="266" r="18"/><circle cx="449" cy="266" r="18"/></g></svg>`;
const dir = await mkdtemp(join(tmpdir(), "parking-browser-"));
const evidence = fileURLToPath(new URL("../test-results/leparking/", import.meta.url));
await mkdir(evidence, { recursive: true });
const socket = join(dir, "reader.sock");
const taxonomy = { Peugeot: ["208"], Renault: ["Zoé", "Clio"], "Test/Brand": ["4×4"] };
let failed = false;

let leboncoinRequests = 0;
const reader = http.createServer((req, res) => {
  if (historyFixture.read(req, res)) return;
  const url = new URL(req.url, "http://localhost");
  if (url.pathname.startsWith("/internal/catalog")) leboncoinRequests++;
  const leboncoin = makeCatalogueRows()[0];
  if (url.pathname === "/internal/catalog/" + leboncoin.source_listing_id) return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(leboncoin));
  if (url.pathname === "/internal/catalog") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
    dataset: "autoworld/leboncoin", brands: Object.keys(modelsByBrand), modelsByBrand, filterOptions, items: [leboncoin], next_cursor: null,
  }));
  if (failed) return res.writeHead(503).end();
  if (url.pathname === "/internal/leparking/presence") return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ present: true }));
  const inventory = url.searchParams.get("q") === "International" ? internationalRows : rows;
  const eligible = inventory.filter(row => (!url.searchParams.get("priceMax") || (row.price_amount_minor !== null && row.price_amount_minor <= Number(url.searchParams.get("priceMax")) * 100))
    && ["brand","model","body"].every(key => !url.searchParams.get(key) || row[key] === url.searchParams.get(key))
    && (!url.searchParams.has("q") || row.title.includes(url.searchParams.get("q"))));
  const codes = url.searchParams.getAll("pays");
  const selected = eligible.filter(row => (!codes.length || codes.includes(row.country))
    && (!url.searchParams.has("after") || row.source_listing_id > url.searchParams.get("after")));
  const countries = [...new Set(eligible.map(row => row.country).filter(Boolean))].map(country => ({ country, total: eligible.filter(row => row.country === country).length }))
    .filter(entry => entry.total > 0);
  const size = Number(url.searchParams.get("limit"));
  if (url.pathname === "/internal/leparking/models") return res.writeHead(200, { "content-type": "application/json" })
    .end(JSON.stringify({ models: taxonomy[url.searchParams.get("brand")] ?? [] }));
  if (url.pathname === "/internal/leparking/count") return res.writeHead(200, { "content-type": "application/json" })
    .end(JSON.stringify({ count: selected.length, capped: false }));
  const brand = url.searchParams.get("brand");
  const body = url.pathname === "/internal/leparking"
    ? { dataset: "autoworld/leparking", brands: Object.keys(taxonomy), modelsByBrand: brand && taxonomy[brand] ? { [brand]: taxonomy[brand] } : {},
      filterOptions: { fuel: ["Électrique"], gearbox: ["Automatique"], body: ["Citadine"], color: ["Bleu"], upholstery: [] },
      countries, items: selected.slice(0, size), next_cursor: selected.length > size ? selected[size - 1].source_listing_id : null }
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
  if (!req.headers["x-test-anonymous"]) req.headers["x-aw-favorites-scope"] = "a".repeat(64);
  return handle(req, res);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
async function countryNavigation(browser) {
  const page = await browser.newPage();
  await page.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  try {
    const short = base + "/catalogue?pays=FR";
    const canonical = base + "/catalogue?pays=FR&source=leparking";
    const response = await page.request.get(short, { maxRedirects: 0 });
    assert.equal(response.status(), 308);
    assert.equal(new URL(response.headers().location, base).href, canonical);
    for (const path of ["/catalogue/favoris", "/catalogue/1"]) {
      const shared = await page.request.get(base + path + "?pays=FR", { maxRedirects: 0 });
      assert.equal(shared.status(), 308);
      assert.equal(new URL(shared.headers().location, base).href, base + path + "?pays=FR&source=leparking");
    }
    await page.goto(short);
    await page.getByRole("link", { name: "Favoris", exact: true }).click();
    await expect(page).toHaveURL(base + "/catalogue/favoris?pays=FR&source=leparking");
    await page.getByRole("link", { name: "Annonces", exact: true }).click();
    await page.getByRole("button", { name: "Mes recherches" }).click();
    await page.getByRole("button", { name: "Enregistrer la recherche" }).click();
    await page.getByRole("button", { name: /^Rouvrir ·/ }).click();
    await expect(page).toHaveURL(base + "/catalogue?source=leparking&pays=FR");
    await expect(page.locator("#catalogue-results li")).toHaveCount(1);
  } finally { await page.close(); }
}

async function mixedSourceFavorite(browser) {
  process.env.LEBONCOIN_CATALOGUE_ENABLED = "1";
  const page = await browser.newPage();
  await page.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  try {
    await page.goto(base + "/catalogue/favoris");
    await page.evaluate(() => globalThis.sessionStorage.setItem(
      "autofindex.catalogue.favoris.v1." + "a".repeat(64), JSON.stringify(["100"])));
    for (const [brand, model, retainedBrand] of [["Test/Brand", "A/B", null], ["Peugeot", "A/B", "Peugeot"]]) {
      const criteria = new URLSearchParams({ source: "leparking", pays: "FR", brand, model,
        after: "lp-00000000", trail: "first", priceMax: "20000" });
      await page.goto(base + "/catalogue/favoris?" + criteria);
      const favorite = page.getByRole("link", { name: /^Peugeot 208/ });
      await expect(favorite).toBeVisible();
      const response = page.waitForNavigation();
      await favorite.click();
      assert.equal((await response).status(), 200);
      const query = new URL(page.url()).searchParams;
      assert.deepEqual(Object.fromEntries(query), { priceMax: "20000", depuis: "favoris",
        ...(retainedBrand ? { brand: retainedBrand } : {}) });
    }
  } finally {
    delete process.env.LEBONCOIN_CATALOGUE_ENABLED;
    await page.close();
  }
}

try {
  assert.equal((await globalThis.fetch(base + "/catalogue/apercu", { headers: { "x-test-anonymous": "1" } })).status, 403);
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      await checkPriceHistory(browser, base, evidence, svg, rows[0].images);
      if (process.argv.includes("--price-history")) continue;
      for (const width of [390,1280]) {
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
          if (rows[0].images.includes(route.request().url())) return route.fulfill({ contentType: "image/svg+xml", body: svg });
          return route.abort();
        });
        async function capture(name) {
          assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), true);
          const audit = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
          assert.deepEqual(audit.violations.map(v => v.id), []);
          if (engine === webkit) {
            await page.screenshot({ fullPage: true, path: join(evidence, width + "-webkit-" + name + ".png") });
            return;
          }
          const paint = await page.evaluate(() => globalThis.parkingPaint);
          assert.ok(paint.cls <= 0.1 && paint.lcp > 0 && paint.lcp < 2500, JSON.stringify(paint));
          console.log(name, width, paint);
          await page.screenshot({ fullPage: true, path: join(evidence, width + "-" + name + ".png") });
        }
        await page.goto(base + "/catalogue?after=123");
        await expect(page).toHaveURL(base + "/catalogue");
        await expect(page.locator("#catalogue-results li")).toHaveCount(3);
        await page.goto(base + "/catalogue?sort=price-asc&after=price-asc~100~99");
        await expect(page).toHaveURL(base + "/catalogue");
        await page.goto(base + "/catalogue?source=leboncoin");
        await expect(page.locator("#catalogue-results li")).toHaveCount(3);
        await expect(page.getByText(/leboncoin/i)).toHaveCount(0);
        await page.goto(base + "/catalogue?limit=1");
        await page.getByRole("link", { name: "Page suivante" }).click();
        await expect(page.locator("#catalogue-results li")).toHaveCount(1);
        await expect(page.locator("#catalogue-results")).toContainText("Renault Zoé");
        await page.locator("#catalogue-recherche").fill("208");
        await page.locator("#catalogue-recherche").press("Enter");
        await expect(page.locator("#catalogue-results")).toContainText("Peugeot 208");
        await expect(page.locator("#catalogue-results li")).toHaveCount(1);
        const previews = [];
        page.on("request", request => {
          if (new URL(request.url()).pathname === "/catalogue/apercu") previews.push(request.url());
        });
        const response = await page.goto(base + "/catalogue");
        assert.match(response.headers()["content-security-policy"], /https:\/\/cloud\.leparking\.fr/);
        const first = page.getByRole("link", { name: /^Peugeot 208 Allure/ });
        await expect(first).toHaveAttribute("href", /\/catalogue\/1\?source=leparking/);
        await expect(page.locator("#catalogue-results")).toContainText("31000 · Occitanie · France");
        await expect(page.locator('[name="upholstery"], [name="doors"], [name="seatsMin"], [name="firstOwner"], [name="serviceBook"], [name="inspectionValid"]')).toHaveCount(0);
        await expect(page.locator('a[href*="/tools/"], a[href*="leboncoin"]')).toHaveCount(0);
        await expect(page.getByRole("link", { name: /Voir l'annonce sur Le Parking/ }).first()).toHaveAttribute("href", rows[0].detail_url);
        await page.keyboard.press("Tab");
        await capture("liste");
        assert.deepEqual(await page.locator("#catalogue-brand option").allTextContents(), ["Toutes les marques", ...Object.keys(taxonomy)]);
        assert.equal(previews.length, 0);
        const status = page.locator(".catalogue-count [role=status]");
        await expect(status).toBeEmpty();
        await expect(status).toHaveAttribute("aria-atomic", "true");
        await page.locator(".catalogue-filters > summary").click();
        const france = page.getByRole("checkbox", { name: "France (1)" });
        await france.focus();
        await france.press("Space");
        await expect(status).toHaveText("1 annonce");
        await page.getByRole("checkbox", { name: "Allemagne (1)" }).check();
        await expect(status).toHaveText("2 annonces");
        await page.evaluate(theme => { globalThis.document.documentElement.dataset.awTheme = theme; }, width === 390 ? "dark" : "light");
        await capture("pays");
        await page.evaluate(() => { delete globalThis.document.documentElement.dataset.awTheme; });
        await page.getByRole("button", { name: "Appliquer les filtres" }).click();
        await expect(page.locator("#catalogue-results li")).toHaveCount(2);
        await first.press("Enter");
        await expect(page.locator("dd").filter({ hasText: /^France$/ })).toBeVisible();
        await page.getByRole("link", { name: /Retour aux (résultats|annonces)/ }).first().click();
        assert.deepEqual(new URL(page.url()).searchParams.getAll("pays").sort(), ["DE", "FR"]);
        await page.getByRole("link", { name: "Retirer le filtre France" }).click();
        await expect(page.locator("#catalogue-results li")).toHaveCount(1);
        await page.goto(base + "/catalogue?q=International&pays=AD");
        await page.locator(".catalogue-filters > summary").click();
        await expect(page.locator(".catalogue-country summary")).toHaveText("Autres pays (31)");
        await page.evaluate(theme => { globalThis.document.documentElement.dataset.awTheme = theme; }, width === 390 ? "dark" : "light");
        await capture("autres-pays");
        await page.goto(base + "/catalogue?source=leparking&pays=IT");
        await expect(page.getByText("Aucune annonce pour cette recherche")).toBeVisible();
        await page.goto(base + "/catalogue");
        await expect(page.locator("#catalogue-results")).toContainText("Pays non précisé");
        const previewRoute = "**/catalogue/apercu?**";
        let failModels, failCount;
        const modelsResponse = new Promise(resolve => { failModels = resolve; });
        const countResponse = new Promise(resolve => { failCount = resolve; });
        await page.route(previewRoute, async route => {
          await (new URL(route.request().url()).searchParams.has("facet") ? modelsResponse : countResponse);
          await route.fulfill({ status: 503 });
        });
        await page.locator("#catalogue-brand").selectOption("Renault");
        const modelSelect = page.locator("#catalogue-model");
        await expect(modelSelect).toHaveAttribute("aria-busy", "true");
        await expect(modelSelect.locator("option:checked")).toHaveText("Chargement des modèles…");
        await expect(page.locator(".catalogue-count [aria-hidden=true]")).toHaveText("Calcul en cours…");
        await expect(status).toBeEmpty();
        failCount();
        await expect(status).toHaveText("Nombre indisponible — les filtres restent applicables");
        failModels();
        const retryModels = page.getByRole("button", { name: "Réessayer" });
        await expect(page.getByRole("status").filter({ hasText: "Modèles indisponibles" })).toHaveCount(1);
        await expect(modelSelect.locator("option:checked")).toHaveText("Tous les modèles");
        await expect(retryModels).toBeVisible();
        await expect(page.getByRole("button", { name: "Appliquer les filtres" })).toBeEnabled();
        await capture("apercu-indisponible");
        await page.unroute(previewRoute);
        await retryModels.click();
        await expect(modelSelect).toBeEnabled();
        await context.setOffline(true);
        await page.locator("#catalogue-brand").selectOption("Test/Brand");
        await expect(retryModels).toBeVisible();
        await expect(status).toHaveText("Nombre indisponible — les filtres restent applicables");
        await capture("apercu-hors-ligne");
        await context.setOffline(false);
        await retryModels.click();
        await expect(modelSelect).toBeEnabled();
        await page.locator("#catalogue-brand").selectOption("");
        await page.locator("#priceMax").fill("20000");
        await expect(page.locator(".catalogue-count")).toHaveText("1 annonce");
        await page.locator("#priceMax").fill("");
        await expect(page.locator(".catalogue-count")).toHaveText("3 annonces");
        await page.locator("#catalogue-brand").selectOption("Test/Brand");
        await expect(page.locator(".catalogue-count")).toHaveText("0 annonce correspondante");
        await capture("compteur-zero");
        await page.locator("#catalogue-brand").selectOption("Renault");
        await expect(page.locator(".catalogue-count")).toHaveText("2 annonces");
        await page.locator("#catalogue-model").selectOption("Zoé");
        await expect(page.locator(".catalogue-count")).toHaveText("1 annonce");
        await page.locator(".catalogue-filters > summary").click();
        await page.getByLabel("Carrosserie", { exact: true }).selectOption("Citadine");
        await page.getByRole("button", { name: "Appliquer les filtres" }).click();
        await expect(page).toHaveURL(/body=Citadine/);
        assert.equal(new URL(page.url()).searchParams.get("source"), "leparking");
        await expect(page.locator("#catalogue-results li")).toHaveCount(1);
        await expect(page.locator("#catalogue-results")).toContainText("Renault Zoé");
        await page.goto(base + "/catalogue");
        await first.press("Enter");
        const origin = page.getByRole("link", { name: /Voir l'annonce sur Le Parking/ });
        await expect(origin).toHaveAttribute("href", rows[0].detail_url);
        await expect(page.locator('a[href*="/tools/"]')).toHaveCount(0);
        await context.route(rows[0].detail_url, route => route.fulfill({ contentType: "text/plain", body: "Fiche synthétique" }));
        const [popup] = await Promise.all([page.waitForEvent("popup"), origin.click()]);
        await expect(popup).toHaveURL(rows[0].detail_url);
        await popup.close();
        await page.locator(".catalogue-photos summary").click();
        const photoLinks = page.locator(".catalogue-photos a");
        assert.deepEqual(await photoLinks.evaluateAll(links => links.map(link => link.href)), rows[0].images);
        for (const link of await page.locator('a[href^="https://"]').all()) {
          await expect(link).toHaveAttribute("target", "_blank");
          await expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
          await expect(link).toHaveAccessibleName(/nouvel onglet/);
        }
        await expect(page.locator("del")).toBeVisible();
        await page.locator(".catalogue-photo-frame img").evaluate(image => image.decode());
        await expect(page.locator('time[datetime="2026-12-01"]')).toHaveText("1 décembre 2026");
        await expect(page.locator('time[datetime="2026-12-02T00:00:00Z"]')).toHaveText("2 décembre 2026");
        await page.evaluate(theme => { globalThis.document.documentElement.dataset.awTheme = theme; }, width === 390 ? "dark" : "light");
        await capture("photo");
        await page.getByRole("button", { name: /Favori · Peugeot/ }).click();
        await expect(page.getByRole("button", { name: /Favori · Peugeot/ })).toHaveAttribute("aria-pressed", "true");
        await page.getByRole("link", { name: "Annonce suivante" }).click();
        await expect(page.getByText("Lien vers l'annonce d'origine indisponible")).toBeVisible();
        await expect(page.locator('a[href*="leparking.fr"]')).toHaveCount(0);
        await expect(page.getByText("Aucune photo disponible")).toBeVisible();
        await expect(page.getByText("<img src=x onerror=alert(1)>", { exact: true })).toBeVisible();
        await expect(page.locator("img[onerror]")).toHaveCount(0);
        await capture("sans-photo");
        await expect(page.getByText("Prix non renseigné")).toBeVisible();
        await page.getByRole("button", { name: /Favori · Renault/ }).click();
        await expect(page.getByRole("button", { name: /Favori · Renault/ })).toHaveAttribute("aria-pressed", "true");
        const detail = page.url();
        await page.getByRole("link", { name: "Annonce suivante" }).click();
        const choices = page.getByRole("group", { name: "Choisir une photo" });
        const buttons = choices.getByRole("button");
        assert.deepEqual(await buttons.evaluateAll(items => items.map(item => item.dataset.photoSrc)), rows[2].images);
        await expect(buttons.nth(0)).toHaveAttribute("aria-pressed", "true");
        await buttons.nth(1).press("Enter");
        await expect(buttons.nth(0)).toHaveAttribute("aria-pressed", "false");
        await expect(buttons.nth(1)).toHaveAttribute("aria-pressed", "true");
        await expect(buttons.nth(1)).toHaveCSS("text-decoration-line", "underline");
        await expect(page.locator(".catalogue-photo-frame img")).toHaveAttribute("src", rows[2].images[1]);
        await expect(page.locator('a[href*="leparking.fr"]')).toHaveCount(0);
        await capture("photos-sans-lien");
        await page.goto(base + "/catalogue/favoris");
        await expect(page.getByRole("link", { name: /Voir l'annonce sur Le Parking/ }).first()).toHaveAttribute("href", rows[0].detail_url);
        for (const name of ["Peugeot", "Renault"]) await page.getByRole("checkbox", { name: new RegExp("Comparer · " + name) }).check();
        await page.getByRole("button", { name: "Comparer", exact: true }).click();
        await expect(page.getByRole("table")).toContainText("Le Parking · N° 00000001");
        await expect(page.getByRole("table").getByRole("link").first()).toHaveAttribute("href", rows[0].detail_url);
        await page.goto(detail);
        failed = true;
        assert.equal((await page.reload()).status(), 503);
        await expect(page.getByRole("heading", { name: "Annonce indisponible" })).toBeVisible();
        await capture("erreur");
        assert.equal((await page.goto(base + "/catalogue?source=leparking")).status(), 200);
        await expect(page.getByText("Le catalogue est momentanément indisponible.")).toBeVisible();
        await page.goto(base + "/catalogue?html=1");
        await expect(page.getByText("Le catalogue est momentanément indisponible.")).toBeVisible();
        await expect(page.getByRole("link", { name: "Consulter Le Parking" })).toHaveCount(0);
        failed = false;
        await page.goto(base + "/catalogue/favoris?comparer=" + makeCatalogueRows()[0].source_listing_id + ",lp-00000000");
        await expect(page.getByRole("alert").filter({ hasText: "Une annonce n’est plus disponible" })).toBeVisible();
        const legacyId = makeCatalogueRows()[0].source_listing_id;
        assert.equal((await page.goto(base + "/catalogue/" + legacyId)).status(), 404);
        await page.evaluate(id => {
          const key = "autofindex.catalogue.favoris.v1." + "a".repeat(64);
          globalThis.sessionStorage.setItem(key, JSON.stringify([id, "lp-00000000"]));
        }, legacyId);
        await page.goto(base + "/catalogue/favoris");
        await expect(page.getByText("Annonce indisponible", { exact: true })).toBeVisible();
        await expect(page.getByRole("link", { name: /^Peugeot 208 Allure/ })).toBeVisible();
        assert.equal(leboncoinRequests, 0);
        await context.close();
        console.log(engine.name(), width, "liste, photo, sans photo, erreur OK");
      }
      await countryNavigation(browser);
      await mixedSourceFavorite(browser);
      leboncoinRequests = 0;
      const native = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
      native.setDefaultTimeout(10000);
      const nativePage = await native.newPage();
      await nativePage.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      await nativePage.goto(base + "/catalogue?pays=FR&html=1");
      await expect(nativePage).toHaveURL(/source=leparking/);
      await nativePage.locator("html").evaluate(root => root.style.setProperty("font-size", "200%", "important"));
      await nativePage.locator(".catalogue-filters > summary").click();
      await nativePage.getByRole("checkbox", { name: "France (1)" }).check();
      await nativePage.getByRole("checkbox", { name: "Allemagne (1)" }).check();
      assert.equal(await nativePage.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), true);
      await nativePage.getByRole("button", { name: "Appliquer les filtres" }).click();
      await expect(nativePage.locator("#catalogue-results li")).toHaveCount(2);
      const share = new URL(await nativePage.getByRole("link", { name: "Lien de recherche" }).getAttribute("href"), base);
      assert.deepEqual(share.searchParams.getAll("pays"), ["DE", "FR"]);
      assert.equal(share.searchParams.get("source"), "leparking");
      await nativePage.goto(share.href + "&html=1");
      await expect(nativePage.locator("#catalogue-results li")).toHaveCount(2);
      await nativePage.goto(base + "/catalogue?q=International&pays=AD&pays=FR&html=1");
      await nativePage.locator(".catalogue-filters > summary").click();
      const group = nativePage.getByRole("group", { name: "Pays", exact: true });
      const shown = group.getByRole("checkbox");
      await expect(shown).toHaveCount(10);
      assert.deepEqual(await shown.evaluateAll(inputs => inputs.map(input => input.value)),
        [...countryCodes.slice(32, 40).reverse(), "AD", "FR"]);
      await expect(group.getByRole("checkbox", { name: "France (0)" })).toBeChecked();
      const summary = group.locator("summary");
      await expect(summary).toHaveText("Autres pays (31)");
      await summary.focus();
      await summary.press("Enter");
      await expect(shown).toHaveCount(41);
      const frenchNames = new Intl.DisplayNames("fr", { type: "region" });
      const expectedCountries = countryCodes.slice(1, 32).sort((a, b) =>
        frenchNames.of(a).localeCompare(frenchNames.of(b), "fr"));
      assert.deepEqual(await group.locator("details input").evaluateAll(inputs => inputs.map(input => input.value)),
        expectedCountries);
      await group.locator('input[value="AE"]').check();
      await summary.press("Enter");
      await nativePage.getByRole("button", { name: "Appliquer les filtres" }).click();
      assert.deepEqual(new URL(nativePage.url()).searchParams.getAll("pays").sort(), ["AD", "AE", "FR"]);
      await native.close();
    } finally { await browser.close(); }
  }
} catch (error) {
  process.exitCode = 1;
  console.error(error);
} finally {
  server.closeAllConnections();
  reader.closeAllConnections();
  transport.mock.restore();
  await Promise.all([new Promise(resolve => server.close(resolve)), new Promise(resolve => reader.close(resolve)), app.close()]);
  await rm(dir, { recursive: true, force: true });
}
