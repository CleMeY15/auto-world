// Run against this checkout's private production build. The application still uses fetchDetail.
import assert from "node:assert/strict";
import http from "node:http";
import { mock } from "node:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import next from "next";
import { chromium, webkit, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const root = await mkdtemp(join(tmpdir(), "member-"));
const socket = join(root, "reader.sock");
const directory = new URL("../test-results/private-member-link/", import.meta.url);
await mkdir(directory, { recursive: true });
const item = {
  source_listing_id: "200", source_url: "https://www.leboncoin.fr/ad/voitures/200", source_label: "Leboncoin",
  brand: "Renault", model: "Clio", year: 2022, mileage_km: null, price_amount_minor: null, price_currency: null,
  observed_at: "2026-11-22T12:00:00+00:00", images: [],
};
let detailStatus = 200;
const reader = http.createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/internal/catalog") {
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
      dataset: "autoworld/leboncoin", brands: ["Renault"], modelsByBrand: { Renault: ["Clio"] },
      filterOptions: { fuel: [], gearbox: [], body: [], color: [], upholstery: [] }, items: [item], next_cursor: null,
    }));
  } else if (path === "/internal/catalog/200" && detailStatus === 200) {
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(item));
  } else res.writeHead(path === "/internal/catalog/200" ? detailStatus : 404).end();
});
await new Promise(resolve => reader.listen(socket, resolve));
const get = http.get;
const transport = mock.method(http, "get", (options, ...args) => get(
  options.socketPath === "/run/aw-private-catalog/reader.sock" ? { ...options, socketPath: socket } : options, ...args));
process.env.NODE_ENV = "production";
process.env.LEBONCOIN_CATALOGUE_ENABLED = "1"; // Exercise the reactivated catalogue with synthetic fixtures.
process.env.AUTOFIND_PRIVATE_CATALOG = "1";
const app = next({ dir: fileURLToPath(new URL("../", import.meta.url)), dev: false, hostname: "127.0.0.1" });
await app.prepare();
const handle = app.getRequestHandler();
const web = http.createServer((req, res) => {
  req.headers["x-aw-favorites-scope"] = "a".repeat(64);
  return handle(req, res);
});
await new Promise(resolve => web.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + web.address().port;
const clean = base + "/catalogue/200";
const list = base + "/catalogue?q=Clio&after=100&limit=1&brand=Renault&trail=first";
const copyName = "Copier le lien membre";
const observations = [];

async function inspect(page, name) {
  const axe = await new AxeBuilder({ page }).exclude("nextjs-portal").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  assert.deepEqual(axe.violations.map(v => v.id), []);
  assert(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
  await page.screenshot({ path: fileURLToPath(new URL(name + ".png", directory)) });
  const metrics = await page.evaluate(() => globalThis.__sample);
  if (metrics) {
    assert(metrics.lcp > 0 && metrics.lcp <= 2500);
    if (metrics.cls !== null) assert(metrics.cls <= 0.1);
  }
  observations.push({ name, axeViolations: axe.violations.length, ...metrics });
}

async function journey(browser, engine, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width <= 390 });
  try {
    await context.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await context.addInitScript(() => {
      // The adapter records the write without touching the operator's clipboard.
      const writes = globalThis.__writes = [];
      Object.defineProperty(globalThis.navigator, "clipboard", { configurable: true, value: {
        writeText: async value => {
          writes.push(value);
          await new Promise(resolve => { globalThis.__confirm = resolve; });
        },
      } });
      if (!globalThis.PerformanceObserver.supportedEntryTypes.includes("largest-contentful-paint")) return;
      const supportsCLS = globalThis.PerformanceObserver.supportedEntryTypes.includes("layout-shift");
      const sample = globalThis.__sample = { lcp: 0, cls: supportsCLS ? 0 : null };
      new globalThis.PerformanceObserver(list => {
        for (const entry of list.getEntries()) sample.lcp = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      if (supportsCLS) new globalThis.PerformanceObserver(list => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) sample.cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    const page = await context.newPage();
    await page.goto(list);
    await page.getByRole("link", { name: /Renault Clio/ }).click();
    const favorite = page.getByRole("button", { name: /Favori ·/ });
    await expect(favorite).toBeEnabled();
    await page.evaluate(() => globalThis.history.replaceState(null, "", globalThis.location.href + "&utm_source=test&session=fixture#fragment"));
    const copy = page.getByRole("button", { name: copyName });
    await favorite.focus();
    await page.keyboard.press("Tab");
    await expect(copy).toBeFocused();
    assert.deepEqual(await page.evaluate(() => globalThis.__writes), []);
    const bounds = await copy.boundingBox();
    assert(bounds.width >= 44 && bounds.height >= 44);
    await inspect(page, engine + "-" + width);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Copie en cours" })).toBeVisible();
    await page.keyboard.press("Enter");
    const writes = await page.evaluate(() => globalThis.__writes);
    assert.equal(writes.length, 1);
    const [captured] = writes;
    assert.equal(captured, clean);
    await page.evaluate(() => globalThis.__confirm());
    await expect(page.getByRole("status").filter({ hasText: "Lien copié." })).toBeVisible();
    await page.getByRole("link", { name: "Retour aux annonces" }).click();
    await expect(page).toHaveURL(list);
    await expect(page.getByRole("link", { name: /Renault Clio/ })).toBeFocused();

    item.year = 2023;
    await page.goto(captured);
    await expect(page.getByText("2023", { exact: true })).toBeVisible();
    item.year = 2022;
    await page.goto(captured + "?depuis=favoris");
    await expect(page.getByRole("link", { name: "Retour aux favoris" })).toHaveAttribute("href", "/catalogue/favoris");
    await context.setOffline(true);
    for (const mode of ["denied", "absent"]) {
      await page.evaluate(mode => {
        Object.defineProperty(globalThis.navigator, "clipboard", { configurable: true,
          value: mode === "absent" ? undefined : { writeText: () => Promise.reject(new Error("denied")) },
        });
      }, mode);
      await copy.press("Enter");
      const manual = page.getByRole("textbox", { name: "Lien membre" });
      await expect(manual).toHaveValue(captured);
      await expect(manual).toBeFocused();
      assert(await manual.evaluate(el => el.selectionStart === 0 && el.selectionEnd === el.value.length));
    }
    if (width === 390) {
      await page.setViewportSize({ width: 320, height });
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await page.getByRole("textbox", { name: "Lien membre" }).evaluate(el => el.scrollIntoView({ block: "center" }));
      await inspect(page, engine + "-320-manual");
    }
    await context.setOffline(false);
    for (const [status, title] of [[404, "Annonce ou page introuvable"], [503, "Annonce indisponible"]]) {
      detailStatus = status;
      await page.goto(captured);
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      assert.equal(await copy.count(), 0);
    }
    detailStatus = 200;
    await page.goto(base + "/catalogue/0200");
    await expect(page.getByRole("heading", { name: "Annonce ou page introuvable" })).toBeVisible();
    assert.equal(await copy.count(), 0);
  } finally { await context.close(); }
}

try {
  for (const [name, type] of [["chromium", chromium], ["webkit", webkit]]) {
    const browser = await type.launch();
    try {
      for (const [width, height] of [[390, 844], [1280, 900]]) await journey(browser, name, width, height);
      const slow = await browser.newPage();
      const scripts = Promise.withResolvers();
      await slow.route("**/_next/static/**/*.js", async route => {
        await scripts.promise;
        await route.continue();
      });
      try {
        await slow.goto(clean + "?depuis=favoris", {waitUntil:"commit"});
        const native = slow.getByRole("link", {name:"Lien membre de cette annonce"});
        await expect(native).toBeVisible();
        await expect(native).toHaveAttribute("href", "/catalogue/200");
        await expect(slow.getByRole("button", {name:copyName})).toHaveCount(0);
        await native.focus();
        await Promise.all([slow.waitForURL(clean, {waitUntil:"commit"}), slow.keyboard.press("Enter")]);
      } finally { scripts.resolve(); }
      await expect(slow.getByRole("button", {name:copyName})).toBeVisible();
      await slow.close();
      const plain = await browser.newPage({ javaScriptEnabled: false });
      await plain.goto(clean + "?depuis=favoris&html=1");
      await expect(plain.getByRole("link", { name: "Lien membre de cette annonce" })).toHaveAttribute("href", "/catalogue/200");
      await expect(plain.getByRole("button", { name: copyName })).toBeHidden();
    } finally { await browser.close(); }
  }
  await writeFile(new URL("checks.json", directory), JSON.stringify(observations, null, 2) + "\n");
  console.log(observations);
} catch (error) {
  process.exitCode = 1;
  console.error(error);
} finally {
  web.closeAllConnections();
  reader.closeAllConnections();
  await Promise.all([new Promise(resolve => web.close(resolve)), new Promise(resolve => reader.close(resolve))]);
  await app.close();
  transport.mock.restore();
  await rm(root, { recursive: true, force: true });
}
