import assert from "node:assert/strict";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, expect, webkit } from "@playwright/test";
import { emptySearch, memberInteractions } from "./member-library-interactions.mjs";
import AxeBuilder from "@axe-core/playwright";

const [engine, phase, size] = process.argv.slice(2);
const browser = await (engine === "chromium" ? chromium : webkit).launch();
const base = process.env.TEST_URL;
const evidence = new URL("../test-results/member-library/", import.meta.url);
await mkdir(evidence, { recursive: true });
const stateFile = user => join(process.env.PRIVATE_WEB_STATE, engine + user + ".json");

const scopes = new WeakMap();
async function session(user, saved = false) {
  const context = await browser.newContext({ baseURL: base, ignoreHTTPSErrors: true,
    viewport: size === "desktop" ? { width: 1280, height: 900 } : { width: 320, height: 760 },
    storageState: saved ? stateFile(user) : undefined });
  await context.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  const page = await context.newPage();
  page.on("request", req => {
    if (new URL(req.url()).pathname === "/acces/collection") scopes.set(page, req.headers()["x-aw-expected-scope"]);
  });
  if (engine === "chromium") await page.addInitScript(() => {
    const metrics = globalThis.fixtureMetrics = { lcp: 0, cls: 0 };
    new globalThis.PerformanceObserver(list => {
      for (const entry of list.getEntries()) metrics.lcp = entry.startTime;
    }).observe({type:"largest-contentful-paint", buffered:true});
    new globalThis.PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) metrics.cls += entry.value;
    }).observe({type:"layout-shift", buffered:true});
  });
  await page.goto("/catalogue?brand=Renault");
  if (!saved) {
    for (const asset of ["/acces/launch.webp", "/acces/launch.webp?variant=wordmark"]) {
      const response = await context.request.get(asset);
      assert.equal(response.status(), 200, asset);
      assert.match(response.headers()["content-type"], /image\/webp/);
      assert.ok((await response.body()).length > 100);
    }
    await expect(page.getByRole("img", {name: "AutoFindex"})).toBeVisible();
    assert.ok(await page.getByRole("img", {name: "AutoFindex"}).evaluate(node => node.complete && node.naturalWidth > 0));
    await page.getByLabel("Identifiant").fill(user === "B" ? "other" : "invite");
    await page.getByLabel("Mot de passe").fill(process.env.TEST_PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await context.storageState({ path: stateFile(user) });
  }
  await expect(page.getByRole("button", { name: /^Favori ·/ }).first()).toBeEnabled();
  return page;
}
async function serverCommand(page, command) {
  const headers = {"X-Aw-Expected-Scope": scopes.get(page)};
  const current = await page.context().request.get("/acces/collection", {headers});
  assert.equal(current.status(), 200);
  const {revision, csrf} = await current.json();
  const response = await page.context().request.post("/acces/collection/modifier", {
    headers: {...headers, Origin:base, "X-CSRFToken":csrf}, data:{...command, revision},
  });
  assert.equal(response.status(), 200);
}
const favorite = page => page.getByRole("button", { name: /^Favori ·/ }).first();
async function searches(page) {
  const trigger = page.getByRole("button", { name: "Mes recherches" });
  await trigger.evaluate(element => element.addEventListener("click", () => {
    const start = globalThis.performance.now();
    globalThis.document.addEventListener("click", () => {
      if (globalThis.document.querySelector(".saved-search-dialog").open) element.dataset.openMs = String(globalThis.performance.now() - start);
    }, {once: true});
  }, {capture: true, once: true}));
  await trigger.press("Enter");
  const measured = await trigger.getAttribute("data-open-ms");
  assert.notEqual(measured, null, engine + " : la mesure d’ouverture du dialogue est absente");
  const elapsed = Number.parseFloat(measured);
  assert.ok(elapsed < 100);
  console.log(engine, "dialog open ms", elapsed);
  await expect(page.getByRole("dialog")).toBeVisible();
}
try {
  if (phase === "local") {
    const a = await session("A1");
    assert.equal((await a.context().request.get("/acces/collection")).status(), 404);
    await favorite(a).click();
    await expect(favorite(a)).toHaveAttribute("aria-pressed", "true");
    const key = await a.evaluate(() => Object.keys(globalThis.sessionStorage).find(key => key.startsWith("autofindex.catalogue.favoris.v1.")));
    await a.evaluate(key => globalThis.sessionStorage.setItem(key, '["21","lp-ABCD1234"]'), key);
    await a.goto("/catalogue/favoris");
    const list = a.getByRole("list", {name: "Favoris"});
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list).toContainText("Renault Zoé");
    await expect(a.getByText("Annonce indisponible", {exact:true})).toBeVisible();
    await expect(a.getByRole("button", {name:/Retirer des favoris/})).toHaveCount(1);
    await list.getByRole("button", {name:/Retirer/}).click();
    await expect(a.getByText("Aucun favori visible")).toBeVisible();
    assert.equal(await a.evaluate(key => globalThis.sessionStorage.getItem(key), key), '["21"]');
    await a.goto("/catalogue?brand=Renault");
    await searches(a);
    await a.getByRole("button", {name:"Enregistrer la recherche"}).click();
    await expect(a.getByRole("button", {name:"Rouvrir · Renault"})).toBeVisible();
    assert.equal(scopes.has(a), false);
    const second = await session("A2");
    await searches(second);
    await expect(second.getByText("Aucune recherche enregistrée.")).toBeVisible();
    await emptySearch(second);
    // Previous versions accepted a source-only search. Its accessible name must
    // still distinguish it from another saved search with the same name.
    await a.getByRole("button", {name:"Fermer"}).click();
    await a.evaluate(scope => globalThis.sessionStorage.setItem("autofindex.catalogue.recherches.v1." + scope,
      JSON.stringify(["source=leparking", "source=leparking&brand=Renault"].map(criteria => ({name:"Ma recherche", criteria})))),
    key.slice("autofindex.catalogue.favoris.v1.".length));
    await a.getByRole("button", {name:"Mes recherches"}).click();
    await expect(a.getByRole("button", {name:"Rouvrir · Ma recherche · Toutes les annonces Le Parking"})).toBeVisible();
  } else if (phase === "interactions") {
    await memberInteractions(() => session("A1", true), serverCommand, scopes,
      new URL(engine + "-" + size + "-reprise.png", evidence).pathname);
  } else if (phase === "save") {
    const a = await session("A1");
    const scope = scopes.get(a);
    const auth = a.context().request;
    const endpoint = base + "/acces/collection";
    const receipt = await auth.get(endpoint, {headers: {"X-Aw-Expected-Scope":scope}});
    assert.equal(receipt.status(), 200);
    const {csrf, revision} = await receipt.json();
    const compare = await auth.post("/catalogue/favoris/lecture", {headers: {Origin: base}, data: {
      ids: ["lp-ABCD1234", "lp-ZZZZ0000"], scope, compare: true,
    }});
    assert.equal(compare.status(), 200);
    assert.deepEqual((await compare.json()).map(row => [row.id, row.label]), [
      ["lp-ABCD1234", "Renault Zoé"], ["lp-ZZZZ0000", "Renault Clio"],
    ]);
    const afterCompare = await auth.get(endpoint, {headers: {"X-Aw-Expected-Scope":scope}});
    assert.equal((await afterCompare.json()).revision, revision);
    for (const [origin, token, expected] of [[base, "", 403], ["https://outside.invalid", csrf, 403]]) {
      const refusal = await auth.post(endpoint + "/modifier", { headers: {
        Origin:origin, "X-CSRFToken":token, "X-Aw-Expected-Scope":scope,
      }, data:{op:"addFavorite", id:"42", revision:0} });
      assert.equal(refusal.status(), expected);
      assert.match(refusal.headers()["cache-control"], /no-store/);
    }
    const second = await session("A2");
    await expect(favorite(second)).toHaveAttribute("aria-pressed", "false");
    await session("B");
    await a.bringToFront();
    await favorite(a).press("Enter");
    await expect(favorite(a)).toBeFocused();
    await expect(favorite(a)).toHaveAttribute("aria-pressed", "true");
    await searches(a);
    await a.getByLabel("Nom de la recherche appliquée").fill("Sélection Renault");
    await a.getByRole("button", { name: "Enregistrer la recherche" }).click();
    await expect(a.getByRole("button", { name: "Rouvrir · Sélection Renault" })).toBeVisible();
  } else {
    const b = await session("B", true);
    await expect(favorite(b)).toHaveAttribute("aria-pressed", "false");
    await searches(b);
    await expect(b.getByText("Aucune recherche enregistrée.")).toBeVisible();
    const isolated = await b.context().request.get("/acces/collection", {headers: {"X-Aw-Expected-Scope":scopes.get(b)}});
    const empty = await isolated.json();
    assert.deepEqual([empty.favorites, empty.searches, empty.revision], [[], [], 0]);
    const a = await session("A2", true);
    await expect(favorite(a)).toHaveAttribute("aria-pressed", "true");
    if (engine === "chromium") {
      await expect.poll(() => a.evaluate(() => globalThis.fixtureMetrics.lcp)).toBeGreaterThan(0);
      const metrics = await a.evaluate(() => globalThis.fixtureMetrics);
      assert.ok(metrics.lcp < 2500 && metrics.cls <= 0.1);
      console.log("Chromium HTTPS", metrics);
    }
    await a.goto("/catalogue/favoris?brand=Renault");
    await expect(a.getByRole("list", {name: "Favoris"}).getByRole("link")).toContainText("Renault");
    assert.deepEqual((await new AxeBuilder({page:a}).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze()).violations.map(v => v.id), []);
    await a.screenshot({path: new URL(engine + "-" + size + "-favoris.png", evidence).pathname});
    const outage = process.env.PRIVATE_WEB_SOCKET + ".reader.unavailable";
    await writeFile(outage, "");
    try {
      await a.reload();
      await expect(a.getByText("Chargement impossible", {exact:true})).toBeVisible();
      await expect(a.getByRole("list", {name:"Favoris"}).getByRole("link")).toHaveCount(0);
    } finally { await unlink(outage); }
    await a.getByRole("button", {name:"Réessayer", exact:true}).click();
    await expect(a.getByRole("list", {name:"Favoris"}).getByRole("link")).toContainText("Renault");
    await a.goto("/catalogue?brand=Renault");
    await searches(a);
    const remove = a.getByRole("button", { name: "Retirer · Sélection Renault" });
    await expect(remove).toBeEnabled();
    await a.screenshot({path: new URL(engine + "-" + size + ".png", evidence).pathname});
    const axe = await new AxeBuilder({page:a}).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();
    assert.deepEqual(axe.violations.map(item => item.id), []);
    await a.setViewportSize({width:320,height:760});
    await a.addStyleTag({content:":root { font-size: 200% }"});
    assert.ok(await a.getByRole("dialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await a.screenshot({path: new URL(engine + "-" + size + "-320-200.png", evidence).pathname});
    await a.getByRole("button", {name:"Fermer"}).click();
    // An out-of-band client changes the account while this page retains its cache.
    const first = await session("A1", true);
    await searches(first);
    await first.getByRole("button", { name: "Retirer · Sélection Renault" }).click();
    await expect(first.getByText("Aucune recherche enregistrée.")).toBeVisible();
    await first.getByRole("button", {name:"Fermer"}).click();
    await a.bringToFront();
    const cachedRead = Promise.withResolvers();
    const releaseCached = Promise.withResolvers();
    await a.route("**/acces/collection", async route => {
      const response = await route.fetch();
      cachedRead.resolve();
      await releaseCached.promise;
      await route.fulfill({response});
    }, {times:1});
    try {
      await searches(a);
      await cachedRead.promise;
      await expect(remove).not.toBeVisible();
      await expect(a.getByRole("dialog")).toContainText("Vérification de la session");
    } finally { releaseCached.resolve(); }
    await expect(a.getByText("Aucune recherche enregistrée.")).toBeVisible();
    await a.getByRole("button", { name: "Fermer" }).click();
    // Drop the reply after the server commits. Only a GET may follow.
    let mutations = 0;
    await a.route("**/acces/collection/modifier", async route => {
      mutations++;
      assert.equal((await route.fetch()).status(), 200);
      await route.abort();
    });
    await favorite(a).click();
    await expect(favorite(a)).toHaveAttribute("aria-pressed", "false");
    await expect(a.locator(".catalogue-favorite-notice")).toContainText("Votre collection a été relue.");
    assert.equal(mutations, 1);
    await first.goto("/catalogue?brand=Renault");
    await expect(favorite(first)).toHaveAttribute("aria-pressed", "false");
    await searches(first);
    await expect(first.getByText("Aucune recherche enregistrée.")).toBeVisible();
    await first.getByRole("button", {name:"Fermer"}).click();
    const scope = scopes.get(first);
    assert.ok(scope?.length === 64);
    const searchKey = "autofindex.catalogue.recherches.v1." + scope;
    await first.evaluate(key => globalThis.sessionStorage.setItem(key,
      JSON.stringify([{name:"Archive masquée", criteria:"q=archive"}, {name:"Recherche de l’onglet", criteria:"source=leparking&q=ancienne"}])), searchKey);
    await searches(first);
    await first.getByRole("button", {name:/Transférer une recherche/}).click();
    await expect(first.getByText("Archive masquée", { exact: false })).toHaveCount(0);
    const removeLegacy = first.getByRole("button", {name:"Retirer · Recherche de l’onglet"});
    await expect(removeLegacy).toBeVisible();
    assert.deepEqual(JSON.parse(await first.evaluate(key => globalThis.sessionStorage.getItem(key), searchKey)), [{name:"Archive masquée", criteria:"q=archive"}]);
    await removeLegacy.click();
    await expect(first.getByText("Aucune recherche enregistrée.")).toBeVisible();
    await first.getByRole("button", {name:"Fermer"}).click();
    // A conflicting first entry must not prevent transferring another entry.
    await serverCommand(first, {op:"addSearch", name:"Nom du compte", criteria:"source=leparking&q=ancienne"});
    await first.evaluate(key => globalThis.sessionStorage.setItem(key, JSON.stringify([
      {name:"Nom de l’onglet", criteria:"source=leparking&q=ancienne"}, {name:"Autre recherche", criteria:"source=leparking&q=suivante"},
    ])), searchKey);
    await searches(first);
    await first.getByRole("button", {name:/Transférer une recherche/}).click();
    await expect(first.getByRole("dialog")).toContainText("La sélection a changé");
    assert.equal(JSON.parse(await first.evaluate(key => globalThis.sessionStorage.getItem(key), searchKey)).length, 2);
    const transferViewport = first.viewportSize();
    await first.setViewportSize({width:320,height:760});
    const transferFont = await first.addStyleTag({content:":root { font-size: 200% }"});
    assert.ok(await first.getByRole("dialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert.deepEqual((await new AxeBuilder({page:first}).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze()).violations.map(item => item.id), []);
    await first.locator(".member-transfer").screenshot({path: new URL(engine + "-" + size + "-transfer-320-200.png", evidence).pathname});
    await transferFont.evaluate(node => node.remove());
    await first.setViewportSize(transferViewport);
    const alternative = first.getByRole("radio", {name:/Autre recherche/});
    await first.getByRole("radio", {name:/Nom de l’onglet/}).press("ArrowDown");
    await expect(alternative).toBeChecked();
    await expect(alternative).toBeFocused();
    await first.getByRole("button", {name:/Transférer une recherche/}).click();
    await expect(first.getByRole("button", {name:"Rouvrir · Autre recherche"})).toBeVisible();
    assert.deepEqual(JSON.parse(await first.evaluate(key => globalThis.sessionStorage.getItem(key), searchKey)), [{name:"Nom de l’onglet", criteria:"source=leparking&q=ancienne"}]);
    await first.getByRole("button", {name:"Retirer · Autre recherche"}).click();
    await first.getByRole("button", {name:"Retirer · Nom du compte"}).click();
    await first.getByRole("button", {name:"Fermer"}).click();
    const localKey = "autofindex.catalogue.favoris.v1." + scope;
    await first.evaluate(key => globalThis.sessionStorage.setItem(key, '["999","lp-ABCD1234"]'), localKey);
    await first.goto("/catalogue/favoris");
    await expect(first.getByText("Aucun favori")).toBeVisible();
    await first.getByRole("button", {name:/Transférer un favori/}).click();
    const savedRow = first.getByRole("list", {name:"Favoris"});
    await expect(savedRow.getByRole("link")).toContainText("Renault");
    assert.equal(await first.evaluate(key => globalThis.sessionStorage.getItem(key), localKey), '["999"]');
    await expect(first.getByRole("button", { name: /Transférer un favori/ })).toHaveCount(0);
    await serverCommand(first, {op:"addFavorite", id:"lp-ZZZZ0000"});
    await first.reload();
    await expect(savedRow.getByRole("link")).toHaveCount(2);
    const revoked = process.env.PRIVATE_WEB_SOCKET + ".reader.revoked";
    await writeFile(revoked, "");
    try {
      await first.reload();
      const missing = savedRow.getByRole("listitem").filter({hasText:"Annonce indisponible"});
      await expect(missing.getByRole("link")).toHaveCount(0);
      await expect(missing).not.toContainText("ABCD1234");
      await missing.getByRole("button", {name:/Retirer/}).click();
      await expect(missing).toHaveCount(0);
      await expect(savedRow.getByRole("listitem")).toHaveCount(1);
      await expect(savedRow.getByRole("link")).toContainText("Renault Clio");
      await savedRow.getByRole("button", {name:/Retirer/}).click();
      await expect(first.getByText("Aucun favori")).toBeVisible();
    } finally { await unlink(revoked); }
    await first.evaluate(key => globalThis.sessionStorage.setItem(key, '{"format":2}'), localKey);
    await first.reload();
    await expect(first.getByText(/est illisible/)).toBeVisible();
    assert.equal(await first.evaluate(key => globalThis.sessionStorage.getItem(key), localKey), '{"format":2}');
    await first.goto("/catalogue?brand=Renault");
    await expect(favorite(first)).toBeEnabled();
    await first.context().setOffline(true);
    await favorite(first).click();
    await expect(favorite(first)).toBeDisabled();
    await expect(first.getByRole("button", {name:"Réessayer", exact:true})).toBeVisible();
    await first.context().setOffline(false);
    await first.getByRole("button", {name:"Réessayer", exact:true}).click();
    await expect(favorite(first)).toBeEnabled();
    await expect(favorite(first)).toHaveAttribute("aria-pressed", "false");
    let rereads = 0;
    first.on("request", req => { if (new URL(req.url()).pathname === "/acces/collection") rereads++; });
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.PageTransitionEvent("pageshow", {persisted:false})));
    await first.evaluate(() => new Promise(resolve => globalThis.requestAnimationFrame(resolve)));
    assert.equal(rereads, 0);
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("pagehide")));
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.PageTransitionEvent("pageshow", {persisted:true})));
    await expect.poll(() => rereads).toBe(1);
    await expect(favorite(first)).toBeEnabled();
    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    await first.route("**/acces/collection", async route => {
      const response = await route.fetch();
      started.resolve();
      await release.promise;
      await route.fulfill({response}).catch(() => {});
    }, {times:1});
    await first.getByRole("button", {name:"Mes recherches"}).click();
    await started.promise;
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    assert.equal(await first.evaluate(() => globalThis.document.documentElement.style.visibility), "hidden");
    await first.context().addCookies(await b.context().cookies());
    release.resolve();
    await first.unrouteAll({behavior:"wait"});
    assert.equal(await first.evaluate(() => globalThis.document.documentElement.style.visibility), "hidden");
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect.poll(() => scopes.get(first)).toBe(scopes.get(b));
    await expect(favorite(first)).toBeEnabled();
    assert.ok(scopes.get(first) === scopes.get(b), "Resumed document must use the current session scope");
    if (engine === "webkit" && size === "mobile") {
      const responses = await Promise.all(Array.from({length: 32}, () =>
        first.context().request.post("/acces/collection/modifier", {headers: {Origin: base}, data: {}})));
      assert.ok(responses.some(response => response.status() === 429), "nginx doit limiter les mutations");
      assert.equal((await first.context().request.get("/acces/collection", {
        headers: {"X-Aw-Expected-Scope": scopes.get(first)},
      })).status(), 200);
    }
  }
  if (phase !== "interactions") console.log(engine, size, phase, "PASS");
} finally { await browser.close(); }
