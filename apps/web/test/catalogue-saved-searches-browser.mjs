// Run against a private web build. Both HTTP servers use ephemeral loopback ports.
import assert from "node:assert/strict";
import http from "node:http";
import { mkdir } from "node:fs/promises";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";
import next from "next";
import { chromium, expect, webkit } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const listen = server => new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const requests = [];
const reader = http.createServer((req, res) => {
  requests.push(req.url);
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({dataset:"autoworld/leboncoin", brands:[], modelsByBrand:{},
    filterOptions:{fuel:[], gearbox:[], body:[], color:[], upholstery:[]}, items:[], next_cursor:null}));
});
await listen(reader);
const get = http.get;
const transport = mock.method(http, "get", (options, ...args) =>
  options.socketPath === "/run/aw-private-catalog/reader.sock"
    ? get({hostname:"127.0.0.1", port:reader.address().port, path:options.path}, ...args) : get(options, ...args));
process.env.LEBONCOIN_CATALOGUE_ENABLED = "1"; // Exercise the reactivated catalogue with synthetic fixtures.
process.env.AUTOFIND_PRIVATE_CATALOG = "1";
process.env.NODE_ENV = "production";
const app = next({dir:fileURLToPath(new URL("../", import.meta.url)), dev:false, hostname:"127.0.0.1"});
await app.prepare();
const handle = app.getRequestHandler();
const first = "a".repeat(64);
let scope = first;
const server = http.createServer((req, res) => {
  delete req.headers["x-aw-favorites-scope"];
  if (scope) req.headers["x-aw-favorites-scope"] = scope;
  void handle(req, res);
});
await listen(server);
const base = "http://127.0.0.1:" + server.address().port;
const criteria = "sort=price-asc&brand=Essai&priceMin=0";
const prefix = "autofindex.catalogue.recherches.v1.";
const directory = new URL("../test-results/task-0159/", import.meta.url);
await mkdir(directory, {recursive:true});

async function exercise(page, variant) {
  const button = name => page.getByRole("button", {name, exact:true});
  const open = () => button("Mes recherches").click();
  const close = () => button("Fermer").click();
  const entry = button("Rouvrir · Trajets du week-end");
  const saved = () => page.evaluate(key => globalThis.sessionStorage.getItem(key), prefix + first);
  const receipt = "**/catalogue/favoris/lecture";
  scope = first;
  const url = base + "/catalogue?" + criteria + "&limit=1&after=price-asc~0~1&trail=first";
  const trigger = button("Mes recherches");
  if (variant.endsWith("-mobile")) {
    const scripts = Promise.withResolvers();
    const pattern = "**/_next/static/**/*.js";
    await page.route(pattern, async route => {
      await scripts.promise;
      await route.continue();
    });
    try {
      await page.goto(url, {waitUntil:"commit"});
      await expect(trigger).toBeVisible();
      assert.ok(await trigger.isDisabled(), "The session dialog must wait for hydration");
    } finally {
      scripts.resolve();
      await page.unrouteAll({behavior:"wait"});
    }
  } else {
    await page.goto(url);
  }
  await expect(trigger).toBeEnabled();
  await page.getByRole("searchbox").fill("brouillon");
  await trigger.evaluate(element => element.addEventListener("click", () => {
    const start = globalThis.performance.now();
    globalThis.document.addEventListener("click", () => {
      if (globalThis.document.querySelector("dialog").open) element.dataset.openMs = String(globalThis.performance.now() - start);
    }, {once:true});
  }, {capture:true, once:true}));
  await trigger.press("Enter");
  const openMs = Number.parseFloat(await trigger.getAttribute("data-open-ms"));
  assert.ok(openMs < 100, "Dialog opening took " + openMs + " ms");
  console.log(variant, "dialog open ms", openMs);
  await expect(page.getByText("Aucune recherche enregistrée.")).toBeVisible();
  assert.equal(await saved(), null);
  const nameField = page.getByLabel("Nom de la recherche appliquée");
  await nameField.fill("Trajets du week-end");
  await page.route(receipt, route => route.abort());
  await button("Enregistrer la recherche").press("Enter");
  await expect(button("Réessayer")).toBeFocused();
  await expect(nameField).toHaveCount(0);
  assert.equal(await saved(), null);
  await page.unroute(receipt);
  await button("Réessayer").press("Enter");
  await expect(nameField).toBeFocused();
  await expect(nameField).toHaveValue("Trajets du week-end");
  await button("Enregistrer la recherche").press("Enter");
  await expect(entry).toBeVisible();
  assert.deepEqual(JSON.parse(await saved()), [{name:"Trajets du week-end", criteria}]);
  await expect(page.getByText("Recherche appliquée", {exact:true})).toBeVisible();
  await expect(button("Enregistrer la recherche")).toHaveCount(0);
  await expect(entry).toBeEnabled();
  assert.deepEqual((await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze()).violations.map(v => v.id), []);
  assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth
    && globalThis.document.querySelector("dialog").scrollWidth <= globalThis.document.querySelector("dialog").clientWidth));
  await page.screenshot({path:fileURLToPath(new URL(variant + ".png", directory))});
  await close();
  await expect(button("Mes recherches")).toBeFocused();
  await page.reload();
  await open();
  const before = requests.length;
  await entry.click();
  await expect(page).toHaveURL(base + "/catalogue?" + criteria);
  await expect(page.getByRole("searchbox")).toBeVisible();
  assert.ok(requests.slice(before).some(url => url.includes("brand=Essai") && !url.includes("after=")));

  await open();
  await button("Retirer · Trajets du week-end").click();
  await expect(page.getByText("Aucune recherche enregistrée.")).toBeVisible();
  assert.deepEqual(JSON.parse(await saved()), []);
  await page.getByLabel("Nom de la recherche appliquée").fill("Trajets du week-end");
  await button("Enregistrer la recherche").click();
  await expect(entry).toBeVisible();
  await page.route(receipt, route => route.abort());
  await button("Retirer · Trajets du week-end").click();
  await expect(button("Réessayer")).toBeVisible();
  await expect(entry).toHaveCount(0);
  assert.equal(JSON.parse(await saved()).length, 1);
  await page.unroute(receipt);
  await button("Réessayer").click();
  await expect(entry).toBeVisible();

  // A receipt arriving after hide/return cannot authorize an old action.
  let release;
  const held = new Promise(resolve => { release = resolve; });
  let started;
  const arrived = new Promise(resolve => { started = resolve; });
  await page.route(receipt, async route => {
    started(); await held;
    await route.fulfill({json:[]});
  });
  await button("Retirer · Trajets du week-end").click();
  await arrived;
  await page.evaluate(() => {
    Object.defineProperty(globalThis.document, "hidden", {configurable:true, value:true});
    globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.evaluate(() => {
    delete globalThis.document.hidden;
    globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
  });
  release();
  await page.unrouteAll({behavior:"wait"});
  await open();
  await expect(entry).toBeVisible();
  // Rotate while visible. The actual route compares the old scope with the new one.
  scope = "b".repeat(64);
  await button("Retirer · Trajets du week-end").click();
  await expect(page).toHaveURL(base + "/catalogue");
  assert.equal(JSON.parse(await saved()).length, 1);
  await open();
  await expect(page.getByText("Aucune recherche enregistrée.")).toBeVisible();
  await expect(entry).toHaveCount(0);
  assert.equal(await saved(), null);
  await close();
  // Rotate on tab return with a collection open in session B.
  await page.goto(base + "/catalogue?" + criteria);
  await open();
  await page.getByLabel("Nom de la recherche appliquée").fill("Session B");
  await button("Enregistrer la recherche").click();
  await expect(button("Rouvrir · Session B")).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(globalThis.document, "hidden", {configurable:true, value:true});
    globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
  });
  scope = "c".repeat(64);
  await Promise.all([page.waitForNavigation(), page.evaluate(() => {
    delete globalThis.document.hidden;
    globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
  })]);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await open();
  await expect(page.getByText("Aucune recherche enregistrée.")).toBeVisible();
  await expect(button("Rouvrir · Session B")).toHaveCount(0);
  await close();

  // Quota failure preserves the existing collection with no success message.
  await page.evaluate(() => {
    globalThis.Storage.prototype.setItem = () => { throw new Error("fixture_quota"); };
  });
  await open();
  await button("Enregistrer la recherche").click();
  await expect(page.getByText("Modification impossible.", {exact:false})).toBeVisible();
  await expect(page.getByText("Aucune recherche enregistrée.")).toBeVisible();
  await page.reload();
  const full = Array.from({length:8}, (_, index) => ({name:"Recherche " + index, criteria:"q=" + index}));
  await page.evaluate(([key, rows]) => globalThis.sessionStorage.setItem(key, JSON.stringify(rows)), [prefix + scope, full]);
  await open();
  await button("Enregistrer la recherche").click();
  await expect(page.getByText("Huit recherches enregistrées.", {exact:false})).toBeVisible();
  assert.equal(await page.evaluate(key => globalThis.sessionStorage.getItem(key), prefix + scope), JSON.stringify(full));
  await close();
  await page.evaluate(key => globalThis.sessionStorage.setItem(key, "{"), prefix + scope);
  await open();
  await expect(page.getByText("Impossible de lire les recherches de cet onglet.")).toBeVisible();
  assert.equal(await page.evaluate(key => globalThis.sessionStorage.getItem(key), prefix + scope), "{");
  await close();
  if (variant === "chromium-mobile") {
    // The same name can describe two different budgets, even with no active search.
    scope = "d".repeat(64);
    for (const budget of [15000, 25000]) {
      await page.goto(base + "/catalogue?priceMax=" + budget);
      await open();
      await nameField.fill("Budget famille");
      await button("Enregistrer la recherche").press("Enter");
      await expect(page.getByText("Recherche enregistrée.", {exact:true})).toBeVisible();
      await close();
    }
    await page.goto(base + "/catalogue/favoris");
    await open();
    const lower = page.getByRole("button", {name:/^Retirer · Budget famille · Jusqu’à 15\s000 €/u});
    const upper = page.getByRole("button", {name:/^Rouvrir · Budget famille · Jusqu’à 25\s000 €/u});
    await expect(upper).toBeVisible();
    await lower.click();
    await expect(page.getByText("Recherche retirée.", {exact:true})).toBeVisible();
    await button("Rouvrir · Budget famille").click();
    await expect(page).toHaveURL(base + "/catalogue?priceMax=25000");
  }
  scope = null;
  await page.reload();
  await open();
  await expect(page.getByText("Recherches indisponibles pour cette session.")).toBeVisible();
}

try {
  for (const [engine, browserType] of Object.entries({chromium, webkit})) {
    const browser = await browserType.launch();
    try {
      for (const [size, viewport] of Object.entries({mobile:{width:390,height:844}, desktop:{width:1280,height:900}})) {
        const context = await browser.newContext({viewport});
        const page = await context.newPage();
        try { await exercise(page, engine + "-" + size); console.log("PASS", engine, size); }
        finally { await context.close(); }
      }
    } finally { await browser.close(); }
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  server.closeAllConnections(); server.close();
  transport.mock.restore(); reader.close(); await app.close();
}
