// Run against this checkout's private production build. The reader and web server
// share an ephemeral loopback port. The transport redirects only the fixture socket.
import assert from "node:assert/strict";
import http from "node:http";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import next from "next";
import { chromium, webkit } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const directory = new URL("../test-results/catalogue-search-share/", import.meta.url);
await mkdir(directory, { recursive: true });
process.env.NODE_ENV = "production";
process.env.LEBONCOIN_CATALOGUE_ENABLED = "1"; // Exercise the reactivated catalogue with synthetic fixtures.
process.env.AUTOFIND_PRIVATE_CATALOG = "1";
const app = next({ dir: fileURLToPath(new URL("../", import.meta.url)), dev: false, hostname: "127.0.0.1" });
await app.prepare();
const handle = app.getRequestHandler();
const item = {
  source_listing_id: "100", source_url: "https://www.leboncoin.fr/ad/voitures/100", source_label: "Leboncoin",
  brand: "Peugeot", model: "208", year: 2022, price_amount_minor: 1950000, price_currency: "EUR",
  observed_at: "2026-11-22T12:00:00+00:00", mileage_km: 38700, images: [],
};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/internal/catalog") {
    const q = url.searchParams.get("q");
    if (q === "indisponible") return res.writeHead(503).end();
    return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
      dataset: "autoworld/leboncoin", brands: ["Peugeot"], modelsByBrand: { Peugeot: ["208"] },
      filterOptions: { fuel: [], gearbox: [], body: [], color: [], upholstery: [] },
      items: q === "vide" ? [] : [item], next_cursor: null,
    }));
  }
  req.headers["x-aw-favorites-scope"] = "a".repeat(64);
  return handle(req, res);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;
const get = http.get;
const reader = mock.method(http, "get", (options, ...args) => options.socketPath === "/run/aw-private-catalog/reader.sock"
  ? get(base + options.path, ...args) : get(options, ...args));
const source = base + "/catalogue?q=2022&brand=Peugeot&sort=price-asc&html=1&limit=1&after=price-asc~100~99&trail=first#private";
const expected = base + "/catalogue?sort=price-asc&q=2022&brand=Peugeot";
const samples = [];
try {
  for (const [engine, type] of [["chromium", chromium], ["webkit", webkit]]) {
    const browser = await type.launch();
    try {
      for (const [size, viewport] of [["mobile", {width:390,height:844}], ["desktop", {width:1280,height:900}]]) {
        const context = await browser.newContext({ viewport, locale: "fr-FR", hasTouch: size === "mobile" });
        await context.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
        await context.addInitScript(() => {
          globalThis.sessionStorage.setItem("private-fixture", "favorite-100");
          const perf = globalThis.shareMetrics = { cls: 0, lcp: 0 };
          const Observer = globalThis.PerformanceObserver;
          if (Observer.supportedEntryTypes.includes("layout-shift")) new Observer(list => {
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) perf.cls += entry.value;
          }).observe({type:"layout-shift", buffered:true});
          if (Observer.supportedEntryTypes.includes("largest-contentful-paint")) new Observer(list => {
            perf.lcp = list.getEntries().at(-1).startTime;
          }).observe({type:"largest-contentful-paint", buffered:true});
        });
        if (engine === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
        else await context.addInitScript(() => Object.defineProperty(globalThis.navigator, "clipboard", {
          configurable: true, value: {writeText: async value => { globalThis.copied = value; }},
        }));
        const page = await context.newPage();
        await page.goto(source);
        const button = page.getByRole("button", { name: "Copier le lien de recherche" });
        await button.waitFor();
        await page.getByRole("searchbox").fill("brouillon");
        await page.locator("#catalogue-sort").selectOption("km-desc");
        await page.locator("#priceMax").fill("300");
        await button.focus();
        await page.keyboard.press("Enter");
        await page.getByRole("status").filter({hasText:"Lien copié."}).waitFor();
        const copied = await page.evaluate(async chromium => chromium ? globalThis.navigator.clipboard.readText() : globalThis.copied, engine === "chromium");
        assert.equal(copied, expected);
        await page.evaluate(() => {
          globalThis.shareWrites = 0;
          Object.defineProperty(globalThis.navigator, "clipboard", { configurable:true, value:{
            writeText: () => new Promise((resolve, reject) => {
              globalThis.shareWrites++;
              globalThis.finishCopy = ok => ok ? resolve() : reject(new Error("denied"));
            }),
          } });
        });
        await button.focus();
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        assert.equal(await page.evaluate(() => globalThis.shareWrites), 1);
        await page.evaluate(() => globalThis.finishCopy(true));
        await page.getByRole("status").filter({hasText:"Lien copié."}).waitFor();
        assert.equal(await button.evaluate(el => el === globalThis.document.activeElement), true);
        await page.keyboard.press("Enter");
        assert.equal(await page.evaluate(() => globalThis.shareWrites), 2);
        const search = page.getByRole("searchbox");
        await search.fill("essai");
        await search.press("End");
        await page.evaluate(() => globalThis.finishCopy(false));
        await page.getByRole("textbox", {name:"Lien de recherche"}).waitFor();
        await page.keyboard.type(" suite");
        assert.equal(await search.inputValue(), "essai suite");
        assert.equal(await search.evaluate(el => el.selectionStart), 11);
        await button.focus();
        await page.keyboard.press("Enter");
        assert.equal(await page.evaluate(() => globalThis.shareWrites), 3);
        await page.evaluate(() => globalThis.finishCopy(false));
        await page.waitForFunction(() => globalThis.document.activeElement?.id === "search-share-url");
        assert.equal(await page.locator("#search-share-url").evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), expected);
        await page.evaluate(denied => Object.defineProperty(globalThis.navigator, "clipboard", { configurable:true,
          value: denied ? { writeText: async () => { throw new Error("denied"); } } : undefined }), size === "desktop");
        await context.setOffline(true);
        await button.click();
        const field = page.getByRole("textbox", {name:"Lien de recherche"});
        await field.waitFor();
        assert.deepEqual(await field.evaluate(el => [el === globalThis.document.activeElement, el.value.slice(el.selectionStart, el.selectionEnd)]), [true, expected]);
        assert.equal(page.url(), source);
        await context.setOffline(false);
        await field.scrollIntoViewIfNeeded();
        const axe = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();
        assert.deepEqual(axe.violations.map(v => v.id), []);
        assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), true);
        assert.ok((await button.boundingBox()).height >= 44);
        await page.screenshot({path: fileURLToPath(new URL(engine + "-" + size + ".png", directory))});
        const metrics = await page.evaluate(() => globalThis.shareMetrics);
        if (engine === "chromium") assert.ok(metrics.lcp > 0 && metrics.lcp < 2500 && metrics.cls <= .1, JSON.stringify(metrics));
        samples.push({engine, size, axeViolations: axe.violations.length, ...(engine === "chromium" ? metrics : {})});
        if (engine === "chromium" && size === "mobile") {
          await page.setViewportSize({width:320, height:740});
          await page.addStyleTag({content:"html { font-size: 200% !important; }"});
          await field.scrollIntoViewIfNeeded();
          assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), true);
          await page.screenshot({path: fileURLToPath(new URL("chromium-320-200.png", directory))});
        }
        await page.goto(copied);
        await page.getByRole("heading", {name:"Résultats de recherche"}).waitFor();
        await page.goto(base + "/catalogue?q=vide");
        await page.getByRole("heading", {name:"Aucune annonce pour cette recherche"}).waitFor();
        await button.waitFor();
        await page.goto(base + "/catalogue?q=indisponible");
        await page.getByRole("link", {name:"Réessayer"}).waitFor();
        assert.equal(await button.count(), 0);
        await context.close();
      }
      const plain = await browser.newPage({javaScriptEnabled:false});
      await plain.goto(source);
      const link = plain.getByRole("link", {name:"Lien de recherche"});
      assert.equal(new URL(await link.getAttribute("href"), base).href, expected);
      await link.focus();
      await plain.keyboard.press("Enter");
      await plain.waitForURL(expected);
    } finally { await browser.close(); }
  }
  await writeFile(new URL("checks.json", directory), JSON.stringify(samples, null, 2) + "\n");
  console.log(samples);
} catch (error) {
  process.exitCode = 1;
  console.error(error);
} finally {
  reader.mock.restore();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await app.close();
}
