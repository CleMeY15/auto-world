// Run through private-catalog-browser.mjs --direct-comparison, using its Next
// server, temporary reader socket, scope boundary and axe/performance checks.
import assert from "node:assert/strict";
import { expect } from "@playwright/test";

const rows = ["Clio", "Zoé", "Captur", "Mégane"].map((model, i) => ({
  source_listing_id: "lp-0000000" + i, title: "Renault " + model, brand: "Renault", model,
  country: "FR", year: i === 1 ? null : 2021 + i, mileage_km: i === 1 ? null : 42000,
  price_amount_minor: [1290000, null, 1549000, 1700000][i], old_price_minor: null,
  fuel: ["Essence", "Électrique", null, "Diesel"][i], images: [],
  observed_at: "2026-12-0" + (i + 1) + "T10:00:00Z",
  detail_url: i === 1 ? null : `https://www.leparking.fr/voiture-occasion-detail/exemple/0000000${i}.html`,
}));
const ids = rows.map(row => row.source_listing_id);
const query = "/catalogue?source=leparking&q=Renault&pays=FR&sort=price-asc&after=price-asc~900000~lp-0000000Z&trail=first";
const lookup = "/catalogue/favoris/lecture";
let active = false;
let fault;
let reads = 0;
const json = (res, body) => res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(body));
export const directFixture = {
  read(url, res) {
    if (!active) return false;
    if (url.pathname === "/internal/leparking") {
      return json(res, { dataset: "autoworld/leparking", brands: ["Renault"], modelsByBrand: {},
        filterOptions: { fuel: [], gearbox: [], body: [], color: [], upholstery: [] },
        countries: [{ country: "FR", total: 4 }], items: rows, next_cursor: null });
    }
    const row = rows.find(item => url.pathname === "/internal/leparking/" + item.source_listing_id);
    if (!row) return res.writeHead(404).end();
    reads++;
    if (fault && row === rows[1]) return res.writeHead(fault).end();
    return json(res, row === rows[0] ? { ...row, price_amount_minor: 1290027, observed_at: "2026-12-08T10:00:00Z" } : row);
  },
  gateway(req, res) {
    if (!active) return false;
    const member = process.env.AUTOFIND_MEMBER_LIBRARY === "1";
    if (member) req.headers["x-aw-member-library"] = "1";
    if (req.url !== "/acces/collection") return false;
    if (!member || req.headers["x-aw-expected-scope"] !== req.headers["x-aw-favorites-scope"]) return res.writeHead(403).end();
    return json(res, { revision: 1, format: 1, favorites: [ids[3]], searches: [], csrf: "z".repeat(64) });
  },
};

const storage = () => [JSON.stringify(globalThis.sessionStorage), JSON.stringify(globalThis.localStorage)];
const scrollY = () => globalThis.scrollY;
async function journey({ browser, engine, base, inspect, observePerformance, firstScope, setScope }, member, size, width, height) {
  const name = `${engine}-direct-${member ? "member" : "local"}-${size}`;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 400, locale: "fr-FR", reducedMotion: "reduce" });
  if (engine === "chromium") await context.addInitScript(observePerformance);
  else await context.addInitScript(() => {
    // WebKit exposes LCP but currently lacks layout-shift entries.
    globalThis.directLcp = 0;
    new globalThis.PerformanceObserver(list => {
      for (const entry of list.getEntries()) globalThis.directLcp = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  if (size === "large") await context.addInitScript(() => {
    const observer = new globalThis.MutationObserver(() => {
      if (!globalThis.document.documentElement) return;
      globalThis.document.documentElement.style.fontSize = "200%";
      observer.disconnect();
    });
    observer.observe(globalThis.document, { childList: true });
  });
  const page = await context.newPage();
  const writes = [];
  const requests = [];
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", req => {
    if (req.method() === "GET") return;
    if (req.url() === base + lookup) requests.push(req.postDataJSON());
    else writes.push(req.url());
  });
  await page.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  const checks = page.locator(".direct-choice input");
  const compare = page.getByRole("button", { name: "Comparer", exact: true });
  const clear = page.getByRole("button", { name: "Vider", exact: true });
  const table = page.getByRole("table", { name: "Caractéristiques publiées" });
  const back = page.getByRole("button", { name: "Retour aux résultats" });
  const dialog = page.getByRole("dialog");
  const select = async i => {
    const input = checks.nth(i);
    if (size === "mobile") await input.tap();
    else await input.press("Space");
    await expect(input).toBeChecked();
  };
  try {
    await page.goto(base + query);
    await expect(checks).toHaveCount(4);
    await expect(checks.first()).toBeEnabled();
    await expect(page.getByRole("button", { name: /Favori · Renault Mégane/ })).toHaveAttribute("aria-pressed", String(member));
    const before = await page.evaluate(storage);
    if (size === "large") assert.equal(await page.evaluate(() =>
      globalThis.getComputedStyle(globalThis.document.documentElement).fontSize), "32px");
    assert(await page.locator(".direct-choice, .direct-actions button").evaluateAll(elements =>
      elements.every(el => el.offsetHeight >= 44 && el.offsetWidth >= 44)));
    await expect(compare).toBeDisabled();
    await select(0);
    await expect(compare).toBeDisabled();
    await select(1);
    await expect(compare).toBeEnabled();
    await select(2);
    await expect(checks.last()).toBeDisabled();
    await checks.nth(2).uncheck();
    await select(3);
    await clear.click();
    await expect(page.locator(".direct-choice input:checked")).toHaveCount(0);
    await select(1);
    await select(0);
    await select(2);
    await page.locator(".direct-choice").nth(2).evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await inspect(page, name + "-selection");
    await compare.scrollIntoViewIfNeeded();
    await compare.focus();
    const position = await page.evaluate(scrollY);
    assert.ok(position > 0);
    await compare.press("Enter");
    await expect(dialog.getByRole("heading")).toBeFocused();
    await expect(table.getByRole("columnheader")).toHaveCount(3);
    await expect(table.locator("time")).toHaveText(["2 décembre 2026", "8 décembre 2026", "3 décembre 2026"]);
    await expect(table).toContainText("Lien indisponible");
    await expect(table.getByRole("link")).toHaveCount(2);
    await expect(table.getByRole("link").first()).toHaveAttribute("href", rows[0].detail_url);
    await expect(table.getByRole("link").first()).toHaveAttribute("rel", /noopener noreferrer/);
    await expect(table.locator("tbody th")).toHaveText([/Valeurs différentes · Données incomplètes/,
      /Valeurs différentes · Données incomplètes/, /Données incomplètes/, /Valeurs différentes · Données incomplètes/]);
    await expect(table.locator("tbody").first()).toContainText(/12\s900,27\s€/);
    await expect(table).toContainText("Prix non renseigné");
    await expect(table).toContainText("Non renseignée");
    await expect(table).toContainText("Électrique");
    assert.deepEqual(requests, [{ scope: firstScope, ids: [ids[1], ids[0], ids[2]], compare: true }, { scope: firstScope, ids: [] }]);
    await inspect(page, name + "-three");
    if (size === "large" || size === "mobile") {
      await dialog.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await inspect(page, name + "-values");
      await dialog.evaluate(el => { el.scrollTop = 0; });
    }
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.keyboard.press("Tab");
    await expect(back).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(compare).toBeFocused();
    assert.equal(await page.evaluate(scrollY), position);
    assert.equal(page.url(), base + query);
    await expect(page.locator("#catalogue-sort")).toHaveValue("price-asc");
    await expect(page.locator("#catalogue-recherche")).toHaveValue("Renault");
    await expect(page.locator(".direct-choice input:checked")).toHaveCount(3);
    await checks.nth(2).uncheck();
    await compare.click();
    await expect(table.getByRole("columnheader")).toHaveCount(2);
    await inspect(page, name + "-two");
    if (engine === "webkit") {
      const lcp = await page.evaluate(() => globalThis.directLcp);
      console.log(name, "LCP (ms)", lcp);
      assert(lcp > 0 && lcp < 2500);
    }
    await page.keyboard.press("Escape");
    await expect(compare).toBeFocused();
    assert.deepEqual(await page.evaluate(storage), before);
    if (size === "mobile") {
      await recovery({ page, base, compare, table, back, checks, firstScope, setScope, inspect, name });
    }
    assert.deepEqual(writes, []);
    assert.deepEqual(errors, []);
  } finally {
    fault = undefined;
    setScope(firstScope);
    await context.close();
  }
}

async function recovery({ page, base, compare, table, back, checks, firstScope, setScope, inspect, name }) {
  const retry = page.getByRole("button", { name: "Réessayer" });
  const visibility = hidden => page.evaluate(value => {
    if (value) Object.defineProperty(globalThis.document, "hidden", { configurable: true, value });
    else delete globalThis.document.hidden;
    globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
  }, hidden);
  const scopeB = "b".repeat(64);
  async function selectAgain() {
    setScope(firstScope);
    await page.goto(base + query);
    await expect(checks.first()).toBeEnabled();
    await checks.first().check();
    await checks.nth(1).check();
  }
  async function refused(message) {
    await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
    await expect(page.locator("table, #catalogue-results")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Actualiser les résultats" })).toBeFocused();
  }
  function status(code) {
    return page.waitForResponse(res => res.url() === base + lookup && res.status() === code);
  }
  fault = 503;
  const failure = status(503);
  await compare.click();
  await failure;
  await expect(retry).toBeVisible();
  await expect(table).toHaveCount(0);
  await inspect(page, name + "-error");
  fault = undefined;
  await page.context().setOffline(true);
  await retry.click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("connexion");
  await expect(table).toHaveCount(0);
  await page.context().setOffline(false);
  await retry.press("Enter");
  await expect(table).toBeVisible();
  await back.click();

  const gate = Promise.withResolvers();
  await page.route(base + lookup, async route => { await gate.promise; await route.continue(); }, { times: 1 });
  try {
    await compare.click();
    await expect(page.getByText("Vérification des annonces…")).toBeVisible();
    await inspect(page, name + "-loading");
    await visibility(true);
    await expect(page.locator("table, dialog.direct-dialog")).toHaveCount(0);
    await expect(checks.first()).toBeHidden();
  } finally { gate.resolve(); }
  await visibility(false);
  await expect(compare).toBeVisible();
  await expect(compare).toBeEnabled();
  await expect(table).toHaveCount(0);
  await compare.click();
  await expect(table).toBeVisible();
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
  await expect(page.locator("table")).toHaveCount(0);
  await expect(checks.first()).toBeHidden();
  await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
  await expect(compare).toBeVisible();
  await expect(checks.first()).toBeChecked();
  fault = 404;
  const revoked = status(409);
  await compare.click();
  await revoked;
  await refused("plus disponible");
  fault = undefined;

  await selectAgain();
  const previous = reads;
  setScope(scopeB);
  await compare.click();
  await refused("session a changé");
  assert.equal(reads, previous);

  await selectAgain();
  // Rotate between the detail response and the independent empty receipt.
  await page.route(base + lookup, async route => {
    const response = await route.fetch();
    assert.equal(response.status(), 200);
    assert.equal(response.headers()["cache-control"], "private, no-store");
    setScope(scopeB);
    await route.fulfill({ response });
  }, { times: 1 });
  await compare.click();
  await refused("session a changé");

  await selectAgain();
  await compare.click();
  await expect(table).toBeVisible();
  await visibility(true);
  await expect(page.locator("table")).toHaveCount(0);
  setScope(scopeB);
  const restored = page.waitForEvent("load");
  await visibility(false);
  await restored;
  await expect(checks.first()).toBeEnabled();
  await expect(page.locator("table, .direct-choice input:checked")).toHaveCount(0);
}

async function plainAndBounds({ browser, base, firstScope }) {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.goto(base + query + "&html=1");
    const explanation = page.locator(".direct-results > noscript");
    await expect(explanation).toBeVisible();
    assert.match(await explanation.textContent(), /Activez JavaScript/);
    await expect(page.locator(".direct-choice input").first()).toBeDisabled();
    await expect(page.locator("#catalogue-results .catalogue-row")).toHaveCount(4);
    await expect(page.getByRole("link", { name: "Page précédente" })).toBeVisible();
    const previous = reads;
    for (const invalid of [[], [ids[0]], [ids[0], ids[0]], [ids[0], "lp-invalid"], ids]) {
      const result = await page.request.post(base + lookup, { data: { scope: firstScope, compare: true, ids: invalid } });
      assert.equal(result.status(), 400);
    }
    assert.equal(reads, previous);
    for (const [readerStatus, expected] of [[404, 409], [503, 503]]) {
      fault = readerStatus;
      const result = await page.request.post(base + lookup, { data: { scope: firstScope, compare: true, ids: ids.slice(0, 3) } });
      assert.equal(result.status(), expected);
      assert.equal(await result.text(), "");
      assert.equal(result.headers()["cache-control"], "private, no-store");
    }
  } finally { fault = undefined; await page.close(); }
}

export async function checkDirectComparison(options) {
  const old = { LEBONCOIN_CATALOGUE_ENABLED: process.env.LEBONCOIN_CATALOGUE_ENABLED,
    AUTOFIND_MEMBER_LIBRARY: process.env.AUTOFIND_MEMBER_LIBRARY };
  active = true;
  delete process.env.LEBONCOIN_CATALOGUE_ENABLED;
  try {
    for (const member of [false, true]) {
      if (member) process.env.AUTOFIND_MEMBER_LIBRARY = "1";
      else delete process.env.AUTOFIND_MEMBER_LIBRARY;
      await plainAndBounds(options);
      for (const [size, width, height] of [["mobile", 390, 844], ["desktop", 1280, 900], ["narrow", 320, 844], ["large", 320, 844]]) {
        await journey(options, member, size, width, height);
      }
    }
  } finally {
    active = false;
    for (const key of ["LEBONCOIN_CATALOGUE_ENABLED", "AUTOFIND_MEMBER_LIBRARY"]) {
      if (old[key] === undefined) delete process.env[key];
      else process.env[key] = old[key];
    }
  }
}
