import assert from "node:assert/strict";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, expect, webkit } from "@playwright/test";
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
    viewport: size === "desktop" ? { width: 1280, height: 900 } : { width: 390, height: 844 },
    storageState: saved ? stateFile(user) : undefined });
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
  await page.goto("/catalogue?brand=Peugeot");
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
      if (globalThis.document.querySelector("dialog").open) element.dataset.openMs = String(globalThis.performance.now() - start);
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
  // All four independent browser scenarios share one loopback address.
  // At 60 writes/minute, the full nginx burst of 20 drains in 20 seconds.
  if (phase === "verify" || engine !== "chromium" || size !== "desktop") {
    await new Promise(resolve => setTimeout(resolve, 21000));
  }
  if (phase === "save") {
    const a = await session("A1");
    const scope = scopes.get(a);
    const auth = a.context().request;
    const endpoint = base + "/acces/collection";
    const receipt = await auth.get(endpoint, {headers: {"X-Aw-Expected-Scope":scope}});
    assert.equal(receipt.status(), 200);
    const {csrf} = await receipt.json();
    for (const [origin, token, expected] of [[base, "", 403], ["https://outside.invalid", csrf, 403]]) {
      const refusal = await auth.post(endpoint + "/modifier", { headers: {
        Origin:origin, "X-CSRFToken":token, "X-Aw-Expected-Scope":scope,
      }, data:{op:"addFavorite", id:"42", revision:0} });
      assert.equal(refusal.status(), expected);
      assert.match(refusal.headers()["cache-control"], /no-store/);
    }
    const second = await session("A2");
    await a.goto("/catalogue?source=leparking");
    await favorite(a).click();
    await expect(favorite(a)).toHaveAttribute("aria-pressed", "true");
    await searches(a);
    await a.getByLabel("Nom de la recherche appliquée").fill("Offres Le Parking");
    await a.getByRole("button", { name: "Enregistrer la recherche" }).click();
    await expect(a.getByRole("button", {name:"Rouvrir · Offres Le Parking"})).toBeVisible();
    await second.goto("/catalogue/favoris");
    await expect(second.getByRole("list", {name:"Favoris"})).toContainText("Renault Zoé");
    await second.goto("/catalogue");
    await searches(second);
    await second.getByRole("button", {name:"Rouvrir · Offres Le Parking"}).click();
    await expect(second).toHaveURL(/source=leparking$/);
    await expect(favorite(second)).toHaveAttribute("aria-pressed", "true");
    await favorite(second).click();
    await expect(favorite(second)).toHaveAttribute("aria-pressed", "false");
    await searches(second);
    await second.getByRole("button", {name:"Retirer · Offres Le Parking"}).click();
    await expect(second.getByText("Aucune recherche enregistrée.")).toBeVisible();
    await a.goto("/catalogue?brand=Peugeot");
    await session("B");
    await a.bringToFront();
    await favorite(a).click();
    await expect(favorite(a)).toHaveAttribute("aria-pressed", "true");
    await searches(a);
    await a.getByLabel("Nom de la recherche appliquée").fill("Sélection Peugeot");
    await a.getByRole("button", { name: "Enregistrer la recherche" }).click();
    await expect(a.getByRole("button", { name: "Rouvrir · Sélection Peugeot" })).toBeVisible();
  } else {
    const b = await session("B", true);
    await expect(favorite(b)).toHaveAttribute("aria-pressed", "false");
    await searches(b);
    await expect(b.getByText("Aucune recherche enregistrée.")).toBeVisible();
    const a = await session("A2", true);
    await expect(favorite(a)).toHaveAttribute("aria-pressed", "true");
    if (engine === "chromium") {
      await expect.poll(() => a.evaluate(() => globalThis.fixtureMetrics.lcp)).toBeGreaterThan(0);
      const metrics = await a.evaluate(() => globalThis.fixtureMetrics);
      assert.ok(metrics.lcp < 2500 && metrics.cls <= 0.1);
      console.log("Chromium HTTPS", metrics);
    }
    await a.goto("/catalogue/favoris?brand=Peugeot");
    await expect(a.getByRole("list", {name: "Favoris"}).getByRole("link")).toContainText("Peugeot");
    await a.screenshot({path: new URL(engine + "-" + size + "-favoris.png", evidence).pathname});
    const outage = process.env.PRIVATE_WEB_SOCKET + ".reader.unavailable";
    await writeFile(outage, "");
    try {
      await a.reload();
      await expect(a.getByText("Chargement impossible", {exact:true})).toBeVisible();
      await expect(a.getByRole("list", {name:"Favoris"}).getByRole("link")).toHaveCount(0);
    } finally { await unlink(outage); }
    await a.getByRole("button", {name:"Réessayer", exact:true}).click();
    await expect(a.getByRole("list", {name:"Favoris"}).getByRole("link")).toContainText("Peugeot");
    await a.goto("/catalogue?brand=Peugeot");
    await searches(a);
    const remove = a.getByRole("button", { name: "Retirer · Sélection Peugeot" });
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
    await serverCommand(a, {op:"removeSearch", criteria:"brand=Peugeot"});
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
    const first = await session("A1", true);
    await expect(favorite(first)).toHaveAttribute("aria-pressed", "false");
    await searches(first);
    await expect(first.getByText("Aucune recherche enregistrée.")).toBeVisible();
    await first.getByRole("button", {name:"Fermer"}).click();
    const scope = scopes.get(first);
    assert.ok(scope?.length === 64);
    const searchKey = "autofindex.catalogue.recherches.v1." + scope;
    await first.evaluate(key => globalThis.sessionStorage.setItem(key,
      JSON.stringify([{name:"Recherche de l’onglet", criteria:"q=ancienne"}])), searchKey);
    await searches(first);
    await first.getByRole("button", {name:/Transférer une recherche/}).click();
    const removeLegacy = first.getByRole("button", {name:"Retirer · Recherche de l’onglet"});
    await expect(removeLegacy).toBeVisible();
    assert.equal(await first.evaluate(key => globalThis.sessionStorage.getItem(key), searchKey), null);
    await removeLegacy.click();
    await expect(first.getByText("Aucune recherche enregistrée.")).toBeVisible();
    await first.getByRole("button", {name:"Fermer"}).click();
    // A conflicting first entry must not prevent transferring another entry.
    await serverCommand(first, {op:"addSearch", name:"Nom du compte", criteria:"q=ancienne"});
    await first.evaluate(key => globalThis.sessionStorage.setItem(key, JSON.stringify([
      {name:"Nom de l’onglet", criteria:"q=ancienne"}, {name:"Autre recherche", criteria:"q=suivante"},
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
    await first.getByLabel("Recherche de cet onglet à transférer").selectOption("q=suivante");
    await first.getByRole("button", {name:/Transférer une recherche/}).click();
    await expect(first.getByRole("button", {name:"Rouvrir · Autre recherche"})).toBeVisible();
    assert.deepEqual(JSON.parse(await first.evaluate(key => globalThis.sessionStorage.getItem(key), searchKey)), [{name:"Nom de l’onglet", criteria:"q=ancienne"}]);
    await first.getByRole("button", {name:"Retirer · Autre recherche"}).click();
    await first.getByRole("button", {name:"Retirer · Nom du compte"}).click();
    await first.getByRole("button", {name:"Fermer"}).click();
    const localKey = "autofindex.catalogue.favoris.v1." + scope;
    await first.evaluate(key => globalThis.sessionStorage.setItem(key, '["999"]'), localKey);
    await first.goto("/catalogue/favoris");
    await expect(first.getByText("Aucun favori")).toBeVisible();
    await first.getByRole("button", {name:/Transférer un favori/}).click();
    const savedRow = first.getByRole("list", {name:"Favoris"});
    await expect(savedRow.getByText("Annonce indisponible")).toBeVisible();
    await expect(savedRow.getByRole("link")).toHaveCount(0);
    assert.equal(await first.evaluate(key => globalThis.sessionStorage.getItem(key), localKey), null);
    await savedRow.getByRole("button", {name:/Retirer/}).click();
    await expect(first.getByText("Aucun favori")).toBeVisible();
    await first.evaluate(key => globalThis.sessionStorage.setItem(key, '{"format":2}'), localKey);
    await first.reload();
    await expect(first.getByText(/est illisible/)).toBeVisible();
    assert.equal(await first.evaluate(key => globalThis.sessionStorage.getItem(key), localKey), '{"format":2}');
    await first.goto("/catalogue?brand=Peugeot");
    await expect(favorite(first)).toBeEnabled();
    await first.context().setOffline(true);
    await favorite(first).click();
    await expect(favorite(first)).toBeDisabled();
    await expect(first.getByRole("button", {name:"Réessayer", exact:true})).toBeVisible();
    await first.context().setOffline(false);
    await first.getByRole("button", {name:"Réessayer", exact:true}).click();
    await expect(favorite(first)).toBeEnabled();
    await expect(favorite(first)).toHaveAttribute("aria-pressed", "false");
    // Combined member mode + direct comparison must retain the user's context.
    await first.goto("/catalogue");
    const choices = first.getByRole("checkbox", {name:/^Comparer ·/});
    await expect(choices.first()).toBeEnabled();
    await choices.nth(0).check();
    await choices.nth(1).check();
    await first.locator('[name="q"]').first().fill("Brouillon conservé");
    await first.evaluate(() => { globalThis.memberResumeMarker = true; });
    await first.getByRole("button", {name:"Comparer les offres", exact:true}).click();
    const table = first.getByRole("table", {name:"Caractéristiques publiées"});
    await expect(table).toBeVisible();
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    await expect(table).not.toBeVisible();
    // Visibility alone must not undo a preceding window blur.
    await first.evaluate(() => {
      for (const hidden of [true, false]) {
        Object.defineProperty(globalThis.document, "hidden", { configurable: true, value: hidden });
        globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
      }
    });
    await first.waitForTimeout(150);
    await expect(table).not.toBeVisible();
    assert.equal(await first.evaluate(() => globalThis.document.documentElement.style.visibility), "hidden");
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect(table).toBeVisible();
    await first.context().setOffline(true);
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    await expect(table).not.toBeVisible();
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect(first.getByRole("status").filter({hasText:"Hors ligne / reprise impossible"}).first()).toBeVisible();
    await expect(first.getByText(/Session impossible à vérifier/).first()).toBeVisible();
    assert.equal(await first.evaluate(() => globalThis.memberResumeMarker), true);
    await first.context().setOffline(false);
    await expect(table).toBeVisible();
    assert.equal(await first.evaluate(() => globalThis.memberResumeMarker), true);
    await first.getByRole("button", {name:"Retour aux résultats"}).click();
    await expect(choices.nth(0)).toBeChecked();
    await expect(choices.nth(1)).toBeChecked();
    await expect(first.locator('[name="q"]').first()).toHaveValue("Brouillon conservé");
    // Real authority + nginx + built product: history uses the current member scope.
    await first.goto("/catalogue/100");
    await expect(favorite(first)).toBeEnabled();
    const history = first.locator(".offer-history");
    await history.locator("summary").click();
    await expect(history.locator("li")).toHaveCount(2);
    const response = await first.context().request.post("/catalogue/historique/lecture", {
      headers: { Origin: base }, data: { scope: scopes.get(first), id: "100" },
    });
    assert.equal(response.status(), 200);
    const received = await response.json();
    assert.ok(received.validForMs > 0 && received.validForMs <= 60000);
    assert.equal("expiresAt" in received, false);
    await history.screenshot({path: new URL(engine + "-" + size + "-history.png", evidence).pathname});
    await first.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    await expect(history.locator("ol")).not.toBeVisible();
    const withdrawal = process.env.PRIVATE_WEB_SOCKET + ".reader.history-unavailable";
    await writeFile(withdrawal, "fixture");
    try {
      await first.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
      await expect(history).toContainText("Enregistrements indisponibles pour cette offre.");
      await expect(history.locator("ol")).toHaveCount(0);
    } finally { await unlink(withdrawal); }

    await first.goto("/catalogue?brand=Peugeot");
    await expect(favorite(first)).toBeEnabled();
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
  console.log(engine, size, phase, "PASS");
} finally { await browser.close(); }
