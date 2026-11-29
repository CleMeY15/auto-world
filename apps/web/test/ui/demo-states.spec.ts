import { expect, test, type Page, type Route } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { demoCatalog, demoFixtureVersion, demoRelease, descriptionFields, mockDemoCatalog, v2Envelope, v2Error } from "./demo-v2-fixtures";

const favoriteKey = "auto-world.demo.favorites.v1";
const nextCursor = (value: string) => `cur_${value.repeat(64)}`;
const requestId = `req_${"e".repeat(32)}`;

function evidenceId(value: number) { return `ev_${String(value).padStart(64, "0")}`; }
function listing(index: number, observedAt: string, availability: "active" | "withdrawn" | "deleted" | "missing" = "active", contradictory = false) {
  const latestPrice = evidenceId(index * 10 + 2);
  const mileage = evidenceId(index * 10 + 3);
  return {
    listingId: `lst_state-${String(index).padStart(2, "0")}`,
    availability,
    price: { status: "observed", value: { amountMinor: 2500000 + index * 100000, currency: "EUR" }, evidenceId: latestPrice },
    mileage: { status: "observed", value: { amount: 20000 + index * 1000, unit: "km" }, evidenceId: mileage },
    evidence: [
      ...(contradictory ? [{ evidenceId: evidenceId(index * 10 + 1), field: "price", observedAt: new Date(Date.parse(observedAt) - 1000).toISOString(), confidenceBps: 7000, value: { amountMinor: 2300000 + index * 100000, currency: "EUR" } }] : []),
      { evidenceId: latestPrice, field: "price", observedAt, confidenceBps: 9000, value: { amountMinor: 2500000 + index * 100000, currency: "EUR" } },
      { evidenceId: mileage, field: "mileage", observedAt, confidenceBps: 8500, value: { amount: 20000 + index * 1000, unit: "km" } },
    ],
    ...descriptionFields(index, { contradictory }),
  };
}
function response(results: readonly unknown[], options: { readonly state?: "complete" | "partial" | "stale"; readonly dataAsOf?: string; readonly cursor?: string; readonly fixture?: string; readonly total?: number } = {}) {
  const state = options.state ?? "complete";
  const common = { schemaVersion: 2, dataMode: "synthetic", fixtureVersion: options.fixture ?? demoFixtureVersion, taxonomyRelease: demoRelease, dataAsOf: options.dataAsOf ?? new Date().toISOString(), results, ...(options.cursor ? { nextCursor: options.cursor } : {}) };
  const data = state === "complete" ? { ...common, state, totalCount: options.total ?? results.length } : state === "partial" ? { ...common, state, reason: "projection_incomplete" } : { ...common, state, reason: "projection_stale" };
  return v2Envelope(data, requestId);
}
async function fulfill(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}
async function ready(page: Page) {
  await mockDemoCatalog(page);
  await page.goto("/demo");
  await expect(page.locator("main")).toHaveAttribute("data-demo-hydrated", "true");
}
async function search(page: Page) {
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Résultats de la démo" })).toBeVisible();
}

test("detail exposes withdrawal and historical observations, then restores scroll, filters and trigger focus", async ({ page }) => {
  const at = new Date().toISOString();
  const results = Array.from({ length: 8 }, (_, index) => listing(index + 1, at));
  await page.route("**/api/demo/v2/search", (route) => fulfill(route, response(results)));
  await page.route("**/api/demo/v2/listings/*", (route) => fulfill(route, response([listing(6, at, "withdrawn", true)], { total: 1 })));
  await ready(page);
  await page.getByLabel("Budget maximum (€)").fill("50000");
  await search(page);
  const trigger = page.locator("#demo-result-open-5");
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  await expect(page.getByText("Publication retirée", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Historique des observations" })).toBeVisible();
  await expect(page.locator('[data-history-disclosure="price"] > summary')).toBeVisible();
  await expect(page.getByText(/se contredisent/)).toHaveCount(0);
  await expect(page.getByText(/Plusieurs déclarations synthétiques existent/)).toBeVisible();
  await page.goBack();
  await expect(trigger).toBeFocused();
  await page.getByRole("button", { name: "Modifier les critères" }).click();
  await expect(page.getByLabel("Budget maximum (€)")).toHaveValue("50000");
});

test("direct detail hash handles a missing publication without exposing an identifier", async ({ page }) => {
  await mockDemoCatalog(page);
  await page.route("**/api/demo/v2/listings/*", (route) => fulfill(route, v2Error("not_found", requestId), 404));
  await page.goto("/demo#detail/lst_state-42");
  await expect(page.locator("main")).toHaveAttribute("data-demo-hydrated", "true");
  await expect(page.getByText("Publication non disponible", { exact: true })).toBeVisible();
  await expect(page.getByText("lst_state-42")).toHaveCount(0);
});

test("a detail response that arrives before a mismatched catalog triggers one bounded refresh", async ({ page }) => {
  const at = new Date().toISOString();
  let catalogCalls = 0;
  await page.route("**/api/demo/v2/catalog", async (route) => {
    catalogCalls += 1;
    if (catalogCalls === 1) await new Promise((resolve) => setTimeout(resolve, 150));
    const catalog = catalogCalls === 1 ? { ...demoCatalog, fixtureVersion: "mismatched-fixture" } : demoCatalog;
    await fulfill(route, v2Envelope(catalog));
  });
  await page.route("**/api/demo/v2/listings/*", (route) => fulfill(route, response([listing(1, at)], { dataAsOf: at, total: 1 })));
  await page.goto("/demo#detail/lst_state-01");
  await expect(page.getByText("Libellés synthétiques indisponibles. Les identifiants bruts ne sont jamais affichés.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Marque Alpha fictive · Modèle Alpha 1 fictif", exact: true })).toBeVisible();
  expect(catalogCalls).toBe(2);
  await expect(page.getByText(/make_ui_|model_ui_/)).toHaveCount(0);
});

test("empty, partial, stale, slow and closed error states remain explicit", async ({ page }) => {
  let mode: "empty" | "partial" | "stale" | "slow" | "error" = "empty";
  await page.route("**/api/demo/v2/search", async (route) => {
    if (mode === "error") return fulfill(route, v2Error("read_unavailable", requestId), 503);
    if (mode === "slow") await new Promise((resolve) => setTimeout(resolve, 850));
    const dataAsOf = mode === "stale" ? new Date(Date.now() - 61_000).toISOString() : new Date().toISOString();
    const items = mode === "empty" ? [] : [listing(1, dataAsOf)];
    await fulfill(route, response(items, { state: mode === "partial" ? "partial" : mode === "stale" ? "stale" : "complete", dataAsOf }));
  });
  await ready(page);
  await search(page);
  await expect(page.getByText("Aucun résultat synthétique")).toBeVisible();
  await page.getByRole("button", { name: "Ajuster les critères" }).click();
  mode = "partial"; await search(page); await expect(page.getByText(/projection est partielle/)).toBeVisible();
  await page.getByRole("button", { name: "Modifier les critères" }).click();
  mode = "stale"; await search(page); await expect(page.getByText(/instant de démonstration est ancien/)).toBeVisible();
  await page.getByRole("button", { name: "Modifier les critères" }).click();
  mode = "slow"; await page.getByRole("button", { name: "Rechercher", exact: true }).click(); await expect(page.getByText(/plus de temps que prévu/)).toBeVisible(); await expect(page.getByRole("heading", { name: "Résultats de la démo" })).toBeVisible();
  await page.getByRole("button", { name: "Modifier les critères" }).click();
  mode = "error"; await page.getByRole("button", { name: "Rechercher", exact: true }).click(); await expect(page.getByText("Recherche indisponible")).toBeVisible();
});

test("persistent catalog mismatch or failed refresh clears stale criteria and remains recoverable", async ({ page, browserName }, testInfo) => {
  for (const failedRefresh of [false, true]) {
    let calls = 0;
    const submitted: Record<string, unknown>[] = [];
    await page.unroute("**/api/demo/v2/catalog");
    await page.unroute("**/api/demo/v2/search");
    await page.route("**/api/demo/v2/catalog", async (route) => {
      calls += 1;
      if (calls === 2 && failedRefresh) return fulfill(route, v2Error("read_unavailable"), 503);
      return fulfill(route, v2Envelope(calls >= 3 ? { ...demoCatalog, fixtureVersion: "changed-fixture" } : demoCatalog));
    });
    await page.route("**/api/demo/v2/search", (route) => {
      submitted.push(route.request().postDataJSON());
      return fulfill(route, response([listing(1, new Date().toISOString())], { fixture: "changed-fixture" }));
    });
    await page.goto("/demo");
    await page.getByRole("button", { name: "Afficher les critères avancés" }).click();
    await expect(page.getByLabel("Marque fictive")).toBeEnabled();
    await page.getByLabel("Marque fictive").selectOption("make_ui_alpha");
    await page.getByLabel("Modèle fictif").selectOption("model_ui_alpha_one");
    await search(page);
    await expect(page.getByRole("button", { name: "Réessayer les libellés" })).toBeVisible();
    await expect(page.getByText(failedRefresh ? /libellés synthétiques sont indisponibles/ : /catalogue ne correspond pas/)).toBeVisible();
    const directory = process.env.AW_SCREENSHOT_DIR;
    if (directory) await mkdir(directory, { recursive: true });
    const screenshot = `demo-390-light-catalog-${failedRefresh ? "failed-refresh" : "mismatch"}-${browserName}.png`;
    await page.screenshot({ path: directory ? path.join(directory, screenshot) : testInfo.outputPath(screenshot), fullPage: true, scale: "css" });
    expect(calls).toBe(2);
    await expect(page.getByText("Marque Alpha fictive · Modèle Alpha 1 fictif")).toHaveCount(0);
    await page.getByRole("button", { name: "Modifier les critères" }).click();
    await expect(page.getByLabel("Marque fictive")).toBeDisabled();
    await expect(page.getByLabel("Marque fictive")).toHaveValue("");
    await expect(page.getByLabel("Modèle fictif")).toHaveValue("");
    await page.getByLabel("Année de première immatriculation fictive").fill("2021");
    await search(page);
    expect(submitted[1]).toEqual({ schemaVersion: 2, sort: "listing_asc", firstRegistrationYear: 2021 });
    await page.getByRole("button", { name: "Réessayer les libellés" }).click();
    await expect(page.getByText("Marque Alpha fictive · Modèle Alpha 1 fictif")).toBeVisible();
    expect(calls).toBe(3);
  }
});

test("empty catalog and unavailable labels preserve numeric search and authored history", async ({ page }) => {
  await page.route("**/api/demo/v2/catalog", (route) => fulfill(route, v2Envelope({ ...demoCatalog, taxonomyRelease: { ...demoCatalog.taxonomyRelease, attributions: [], makes: [], models: [] } })));
  await page.route("**/api/demo/v2/listings/*", (route) => fulfill(route, response([listing(1, new Date().toISOString(), "active", true)])));
  await page.goto("/demo#detail/lst_state-01");
  await expect(page.getByText(/catalogue synthétique ne contient aucune marque/)).toBeVisible();
  await expect(page.getByText(/Plusieurs déclarations synthétiques existent/)).toBeVisible();
  await expect(page.getByText(/make_ui_|model_ui_/)).toHaveCount(0);
  await page.getByRole("button", { name: "Recherche", exact: true }).click();
  await page.getByRole("button", { name: "Afficher les critères avancés" }).click();
  await expect(page.getByLabel("Marque fictive")).toBeDisabled();
  await expect(page.getByLabel("Modèle fictif")).toBeDisabled();
  await expect(page.getByLabel("Année de première immatriculation fictive")).toBeEnabled();
});

test("slow catalog explains progress and offline recovery keeps numeric filters usable", async ({ page, context }) => {
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => { release = resolve; });
  let calls = 0;
  await page.route("**/api/demo/v2/catalog", async (route) => {
    calls += 1;
    if (calls === 1) { await held; return route.abort(); }
    return fulfill(route, v2Envelope(demoCatalog));
  });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Afficher les critères avancés" }).click();
  await expect(page.getByText(/catalogue prend plus de temps/)).toBeVisible();
  await context.setOffline(true);
  release?.();
  await expect(page.getByText(/catalogue est indisponible hors connexion/)).toBeVisible();
  await expect(page.getByLabel("Année de première immatriculation fictive")).toBeEnabled();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Réessayer les libellés" }).click();
  await expect(page.getByLabel("Marque fictive")).toBeEnabled();
});

test("catalog failure disables only identity selectors and retry restores them without searching", async ({ page }) => {
  let catalogCalls = 0;
  let searchCalls = 0;
  await page.route("**/api/demo/v2/catalog", async (route) => {
    catalogCalls += 1;
    if (catalogCalls === 1) return fulfill(route, v2Error("read_unavailable"), 503);
    return fulfill(route, v2Envelope(demoCatalog));
  });
  await page.route("**/api/demo/v2/search", async (route) => { searchCalls += 1; await route.abort(); });
  await page.goto("/demo");
  await page.getByRole("button", { name: "Afficher les critères avancés" }).click();
  await expect(page.getByText(/libellés synthétiques sont indisponibles/)).toBeVisible();
  await expect(page.getByLabel("Marque fictive")).toBeDisabled();
  await expect(page.getByLabel("Modèle fictif")).toBeDisabled();
  await expect(page.getByLabel("Année de première immatriculation fictive")).toBeEnabled();
  await page.getByRole("button", { name: "Réessayer les libellés" }).click();
  await expect(page.getByLabel("Marque fictive")).toBeEnabled();
  expect(catalogCalls).toBe(2);
  expect(searchCalls).toBe(0);
});

test("partial and stale results can refresh without losing visible context", async ({ page }) => {
  for (const initialState of ["partial", "stale"] as const) {
    const initialAt = initialState === "stale" ? new Date(Date.now() - 61_000).toISOString() : new Date().toISOString();
    let calls = 0;
    let releaseRefresh: (() => void) | undefined;
    const heldRefresh = new Promise<void>((resolve) => { releaseRefresh = resolve; });
    await page.unroute("**/api/demo/v2/search");
    await page.route("**/api/demo/v2/search", async (route) => {
      calls += 1;
      if (calls === 1) return fulfill(route, response([listing(1, initialAt)], { state: initialState, dataAsOf: initialAt }));
      await heldRefresh;
      const refreshedAt = new Date().toISOString();
      await fulfill(route, response([listing(2, refreshedAt)], { dataAsOf: refreshedAt, total: 1 }));
    });
    await ready(page); await search(page);
    await expect(page.locator(".demo-result-card")).toHaveCount(1);
    await page.getByRole("button", { name: "Actualiser" }).click();
    await expect(page.getByRole("button", { name: "Actualisation…" })).toBeVisible();
    await expect(page.locator(".demo-result-card")).toHaveCount(1);
    await expect(page.getByText(/26.000,00/)).toBeVisible();
    await expect(page.locator("#demo-result-open-0")).toBeDisabled();
    releaseRefresh?.();
    await expect(page.getByText(/27.000,00/)).toBeVisible();
    await expect(page.locator("#demo-result-open-0")).toBeEnabled();
    await expect(page.getByRole("heading", { name: "Résultats de la démo" })).toBeFocused();
  }
});

for (const initialState of ["partial", "stale"] as const) {
  test(`filtered ${initialState} projection paginates from the accepted refresh outcome`, async ({ page }, testInfo) => {
    const budget = { schemaVersion: 2, sort: "listing_asc", priceMaxMinor: 3750050 };
    const at = new Date(Date.now() - (initialState === "stale" ? 75_000 : 5_000)).toISOString();
    const fresh = new Date(Date.now() - 1_000).toISOString();
    const posts: unknown[] = [];
    let releaseRefresh!: () => void;
    const held = new Promise<void>((resolve) => { releaseRefresh = resolve; });
    const capture = async (state: string) => {
      const directory = process.env.AW_SCREENSHOT_DIR;
      if (!directory) return;
      await mkdir(directory, { recursive: true });
      await page.screenshot({ path: path.join(directory, `${testInfo.project.name}-${initialState}-${state}.png`), fullPage: true, scale: "css" });
    };
    await page.route("**/api/demo/v2/search", async (route) => {
      expect(route.request().method()).toBe("POST");
      posts.push(route.request().postDataJSON());
      switch (posts.length) {
        case 1: return fulfill(route, response([listing(1, at)], { state: initialState, dataAsOf: at, cursor: nextCursor("a") }));
        case 2:
          await held;
          if (initialState === "partial") return fulfill(route, v2Error("read_unavailable"), 503);
          return fulfill(route, response([listing(3, fresh)], { dataAsOf: fresh, total: 2, cursor: nextCursor("b") }));
        case 3:
          if (initialState === "partial") return fulfill(route, response([listing(2, at)], { state: initialState, dataAsOf: at }));
          return fulfill(route, v2Error("invalid_cursor"), 400);
        case 4: return fulfill(route, response([listing(4, fresh)], { dataAsOf: fresh }));
        default: throw new Error("Unexpected extra search");
      }
    });

    await ready(page);
    await page.getByLabel("Budget maximum (€)").fill("37500.50");
    await search(page);
    const cards = page.locator(".demo-result-card");
    const more = page.getByRole("button", { name: "Charger plus" });
    await page.getByRole("button", { name: "Actualiser" }).press("Enter");
    await expect(page.getByRole("button", { name: "Actualisation…" })).toBeDisabled();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText(/26.000,00/);
    await expect.poll(() => posts).toEqual([budget, budget]);
    await expect(more).toBeDisabled();
    await expect(page.locator(".demo-results")).toHaveAttribute("aria-busy", "true");
    await capture("pending");
    releaseRefresh();

    if (initialState === "partial") {
      await expect(page.getByText("Impossible de poursuivre la lecture")).toBeVisible();
      await expect(page.getByRole("button", { name: "Recommencer la recherche" })).toBeFocused();
      await expect(more).toBeEnabled();
      await capture("503");
      for (let tab = 0; tab < 6 && !(await more.evaluate((button) => button === document.activeElement)); tab++) {
        await page.keyboard.press("Tab");
      }
      await expect(more).toBeFocused();
      await page.keyboard.press("Enter");
      await expect.poll(() => posts).toEqual([budget, budget, { ...budget, cursor: nextCursor("a") }]);
      await expect(cards).toHaveCount(2);
      await expect(cards.nth(0)).toContainText(/26.000,00/);
      await expect(cards.nth(1)).toContainText(/27.000,00/);
      await expect(page.locator("#demo-result-open-1")).toBeFocused();
    } else {
      await expect(cards).toHaveCount(1);
      await expect(cards.first()).toContainText(/28.000,00/);
      await expect(page.getByRole("heading", { name: "Résultats de la démo" })).toBeFocused();
      await more.press("Space");
      await expect.poll(() => posts).toEqual([budget, budget, { ...budget, cursor: nextCursor("b") }]);
      const restart = page.getByRole("button", { name: "Recommencer la recherche" });
      await expect(restart).toBeFocused();
      await expect(more).toHaveCount(0);
      await expect(cards.first()).toContainText(/28.000,00/);
      await capture("invalid-cursor");
      await restart.press("Enter");
      await expect(cards.first()).toContainText(/29.000,00/);
      expect(posts[3]).toEqual(budget);
    }
    await expect(more).toHaveCount(0);
    await expect(page).toHaveURL(/\/demo#results$/);
    await capture("success");
  });
}

test("favorites explain corrupt, future and denied storage without overwriting it", async ({ page }) => {
  await page.addInitScript(({ key }) => {
    if (sessionStorage.getItem("aw-corrupt-seeded") === null) {
      localStorage.setItem(key, "{broken");
      sessionStorage.setItem("aw-corrupt-seeded", "1");
    }
  }, { key: favoriteKey });
  await ready(page);
  await page.getByRole("button", { name: "Enregistrés", exact: true }).click();
  await expect(page.getByText(/favoris enregistrés sont illisibles/)).toBeVisible();
  await page.getByRole("button", { name: "Réinitialiser les favoris" }).click();
  await page.getByRole("button", { name: "Confirmer la réinitialisation" }).click();
  expect(await page.evaluate((key) => localStorage.getItem(key), favoriteKey)).toBeNull();

  await page.evaluate(({ key }) => localStorage.setItem(key, JSON.stringify({ schemaVersion: 2, listingIds: ["lst_future-01"] })), { key: favoriteKey });
  await page.reload();
  await expect(page.getByText(/version plus récente/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Réinitialiser les favoris" })).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), favoriteKey)).toContain('"schemaVersion":2');

  const denied = await page.context().newPage();
  await denied.addInitScript(() => Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("denied", "SecurityError"); } }));
  await denied.goto("/demo#saved");
  await expect(denied.getByText("Le stockage local est inaccessible. Les changements restent limités à cette session.", { exact: true })).toBeVisible();
  await denied.getByRole("button", { name: "Recherche", exact: true }).click();
  await denied.getByRole("button", { name: "Rechercher", exact: true }).click();
  const deniedFavorite = denied.locator(".demo-result-card").first().getByRole("button", { name: /^(Ajouter aux|Retirer des) favoris$/ });
  await deniedFavorite.click();
  await expect(deniedFavorite).toHaveAttribute("aria-pressed", "true");
  await denied.getByRole("button", { name: "Enregistrés", exact: true }).click();
  await denied.getByRole("button", { name: "Retirer", exact: true }).click();
  const deniedUndo = denied.locator("#demo-favorite-undo");
  await expect(deniedUndo).toBeFocused();
  await deniedUndo.click();
  await expect(denied.getByText("Favori synthétique 1")).toBeVisible();
  await expect(denied.getByRole("button", { name: "Retirer", exact: true })).toBeFocused();
});

for (const finish of ["reloads", "resets"]) {
  test(`a quota-limited tab keeps its favorite and session warning after a peer saves, then ${finish}`, async ({ page, context }) => {
    const at = new Date().toISOString();
    const listings = [listing(1, at), listing(2, at)];
    await context.route("**/api/demo/v2/search", (route) => fulfill(route, response(listings)));
    await context.route("**/api/demo/v2/listings/*", (route) => {
      const result = listings.find((item) => route.request().url().endsWith(item.listingId));
      return fulfill(route, response(result ? [result] : []));
    });
    await page.addInitScript((key) => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (this === localStorage && name === key) throw new DOMException("quota", "QuotaExceededError");
        return setItem.call(this, name, value);
      };
    }, favoriteKey);
    const peer = await context.newPage();
    const buttons = (tab: Page) => tab.locator(".demo-result-card").getByRole("button", { name: /^(Ajouter aux|Retirer des) favoris$/ });
    for (const tab of [page, peer]) {
      await ready(tab);
      await search(tab);
    }
    await buttons(page).first().click();
    await page.getByRole("button", { name: "Enregistrés", exact: true }).click();
    await expect(page.getByText("L’enregistrement local est plein. Les changements restent limités à cette session.")).toBeVisible();

    await buttons(peer).nth(1).click();
    await expect(page.getByText("Les favoris restent disponibles dans cette session, mais ils ne sont pas enregistrés sur cet appareil.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Retirer", exact: true })).toHaveCount(2);
    await expect(buttons(peer).first()).toHaveAttribute("aria-pressed", "false");
    await expect(buttons(peer).nth(1)).toHaveAttribute("aria-pressed", "true");
    expect(await peer.evaluate((key) => JSON.parse(localStorage.getItem(key)!).listingIds, favoriteKey)).toEqual([listings[1]!.listingId]);

    if (finish === "resets") {
      await page.getByRole("button", { name: "Réinitialiser les favoris" }).press("Enter");
      await expect(page.getByText(/Abandonner les modifications de cette session/)).toBeVisible();
      await page.getByRole("button", { name: "Confirmer la réinitialisation" }).press("Enter");
      await expect(page.locator(".demo-announcement")).toHaveText(/modifications de favoris de cette session ont été effacées/);
      expect(await peer.evaluate((key) => JSON.parse(localStorage.getItem(key)!).listingIds, favoriteKey)).toEqual([listings[1]!.listingId]);
    } else {
      await page.reload();
    }
    await expect(page.getByRole("button", { name: "Retirer", exact: true })).toHaveCount(1);
    await expect(page.getByText(/ne sont pas enregistrés sur cet appareil/)).toHaveCount(0);
  });
}

test("successive favorites survive a delayed notification, quota failure and recovery", async ({ page, context }) => {
  const listings = [1, 2, 3].map((index) => listing(index, new Date().toISOString()));
  const ids = listings.map((item) => item.listingId);
  await context.route("**/api/demo/v2/search", (route) => fulfill(route, response(listings)));
  await context.route("**/api/demo/v2/listings/*", (route) =>
    fulfill(route, response(listings.filter((item) => route.request().url().endsWith(item.listingId)))));
  const peer = await context.newPage();
  const buttons = (tab: Page) => tab.locator(".demo-result-card").getByRole("button", { name: /^(Ajouter aux|Retirer des) favoris$/ });
  const saved = () => peer.evaluate((key) => JSON.parse(localStorage.getItem(key)!).listingIds, favoriteKey);
  // Install before the app subscribes so the peer cannot see A's first write yet.
  await peer.addInitScript((key) => {
    let pending: StorageEvent | undefined;
    const hold = (event: StorageEvent) => {
      if (event.key !== key) return;
      event.stopImmediatePropagation();
      pending = event;
      document.documentElement.dataset.heldFavoriteBytes = event.newValue ?? "";
    };
    window.addEventListener("storage", hold);
    window.addEventListener("release-favorite-notification", () => {
      window.removeEventListener("storage", hold);
      if (pending) window.dispatchEvent(pending);
    }, { once: true });
  }, favoriteKey);
  for (const tab of [page, peer]) {
    await ready(tab);
    await search(tab);
  }
  await buttons(page).nth(0).click();
  await expect(peer.locator("html")).toHaveAttribute("data-held-favorite-bytes", JSON.stringify({ schemaVersion: 1, listingIds: ids.slice(0, 1) }));
  await expect(buttons(peer).nth(0)).toHaveAttribute("aria-pressed", "false");
  await buttons(peer).nth(1).click();
  expect(await saved()).toEqual(ids.slice(0, 2));
  await peer.evaluate(() => window.dispatchEvent(new Event("release-favorite-notification")));
  for (const tab of [page, peer]) {
    for (const index of [0, 1]) await expect(buttons(tab).nth(index)).toHaveAttribute("aria-pressed", "true");
  }

  const allowWrites = await page.evaluateHandle((key) => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (this === localStorage && name === key) throw new DOMException("quota", "QuotaExceededError");
      return setItem.call(this, name, value);
    };
    return () => { Storage.prototype.setItem = setItem; };
  }, favoriteKey);
  await buttons(page).nth(0).click();
  await page.getByRole("button", { name: "Enregistrés", exact: true }).click();
  await expect(page.getByText(/L’enregistrement local est plein/)).toBeVisible();
  expect(await saved()).toEqual(ids.slice(0, 2));

  await buttons(peer).nth(2).click();
  await expect(page.getByText(/Les favoris restent disponibles dans cette session/)).toBeVisible();
  const remove = page.locator(".demo-saved-list").getByRole("button", { name: "Retirer", exact: true });
  await expect(remove).toHaveCount(2);
  expect(await saved()).toEqual(ids);

  await allowWrites.evaluate((restore) => restore());
  await remove.first().click();
  await expect(remove).toHaveCount(1);
  await expect(page.getByText(/Les favoris restent disponibles dans cette session/)).toHaveCount(0);
  expect(await saved()).toEqual(ids.slice(2));
  for (const index of [0, 1]) await expect(buttons(peer).nth(index)).toHaveAttribute("aria-pressed", "false");
  await expect(buttons(peer).nth(2)).toHaveAttribute("aria-pressed", "true");
});

test("cross-tab reconciliation, removal, undo and confirmed reset preserve favorite truth", async ({ page }) => {
  const at = new Date().toISOString();
  await page.route("**/api/demo/v2/listings/*", (route) => fulfill(route, response([listing(1, at)], { total: 1 })));
  await ready(page);
  await page.evaluate(({ key }) => {
    const value = JSON.stringify({ schemaVersion: 1, listingIds: ["lst_state-01"] });
    localStorage.setItem(key, value);
    window.dispatchEvent(new StorageEvent("storage", { key, newValue: value, storageArea: localStorage }));
  }, { key: favoriteKey });
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), favoriteKey)).toContain("lst_state-01");
  await page.getByRole("button", { name: "Enregistrés", exact: true }).click();
  await page.getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Annuler" })).toBeFocused();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByText("Favori synthétique 1")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retirer", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Réinitialiser les favoris" }).click();
  await expect(page.getByRole("button", { name: "Confirmer la réinitialisation" })).toBeFocused();
  await page.getByRole("button", { name: "Conserver" }).click();
  await expect(page.getByRole("button", { name: "Réinitialiser les favoris" })).toBeFocused();
  await page.getByRole("button", { name: "Réinitialiser les favoris" }).click();
  await page.getByRole("button", { name: "Confirmer la réinitialisation" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Aucun élément enregistré" })).toBeVisible();
  await expect(page.locator(".demo-saved-list")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), favoriteKey)).toBeNull();
  await expect(page.getByRole("heading", { name: "Mes listes" })).toBeFocused();
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`favorite reset needs a fresh confirmation after a peer edit at ${viewport.width}px`, async ({ page, context }, testInfo) => {
    const at = new Date().toISOString();
    const listings = [listing(1, at), listing(2, at)];
    const ids = listings.map((item) => item.listingId);
    const bytes = (listingIds: string[]) => JSON.stringify({ schemaVersion: 1, listingIds });
    const peer = await context.newPage();
    await mockDemoCatalog(peer);
    await peer.goto("/demo");
    const replace = (value: string) => peer.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: favoriteKey, value });
    const stored = () => peer.evaluate((key) => localStorage.getItem(key), favoriteKey);
    await replace(bytes(ids.slice(0, 1)));
    await page.setViewportSize(viewport);
    await mockDemoCatalog(page);
    await page.route("**/api/demo/v2/listings/*", (route) =>
      fulfill(route, response(listings.filter((item) => route.request().url().endsWith(item.listingId)), { dataAsOf: at })));
    await page.goto("/demo#saved");
    await page.bringToFront();
    const reset = page.getByRole("button", { name: "Réinitialiser les favoris" });
    const confirm = page.getByRole("button", { name: "Confirmer la réinitialisation" });
    const notice = page.locator("#demo-favorite-reset-notice");
    const cards = page.locator(".demo-saved-list > li");
    const heading = page.getByRole("heading", { name: "Mes listes" });
    const capture = async (name: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await testInfo.attach(name, { body: await page.screenshot({ scale: "css", animations: "disabled" }), contentType: "image/png" });
    };
    await expect(cards).toHaveCount(1);
    await reset.press("Enter");
    await expect(confirm).toBeFocused();
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await capture("confirmation");
    await replace(bytes(ids));
    await expect(confirm).toHaveCount(0);
    await expect(notice).toBeFocused();
    await expect(cards).toHaveCount(2);
    await expect(page.locator(".demo-announcement")).toHaveText(/annul|chang/iu);
    await expect(notice).toHaveText("L’effacement a été annulé. Vérifiez la liste des favoris.");
    expect(await stored()).toBe(bytes(ids));
    await expect(notice).toBeInViewport({ ratio: 1 });
    await capture("favoris-actualises");

    // A same-document write changes the shared bytes without notifying this page.
    await reset.press("Enter");
    await expect(confirm).toBeFocused();
    const lastFavorite = bytes(ids.slice(1));
    await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: favoriteKey, value: lastFavorite });
    await page.keyboard.press("Enter");
    await expect(notice).toBeFocused();
    await expect(cards).toHaveCount(1);
    expect(await stored()).toBe(lastFavorite);

    // Tab through the updated favorite to reach a fresh confirmation.
    for (let steps = 0; steps < 12 && !(await reset.evaluate((button) => document.activeElement === button)); steps++) {
      await page.keyboard.press("Tab");
    }
    await expect(reset).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(confirm).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByRole("status").filter({ hasText: "Aucun élément enregistré" })).toBeVisible();
    await expect(heading).toBeFocused();
    expect(await stored()).toBeNull();

    // A future envelope also withdraws consent, even though no reset button remains.
    await replace(bytes(ids));
    await expect(cards).toHaveCount(2);
    await reset.press("Enter");
    await expect(confirm).toBeFocused();
    const future = JSON.stringify({ schemaVersion: 2, listingIds: ids });
    await replace(future);
    await expect(page.getByText(/version plus récente/)).toBeVisible();
    await expect(confirm).toHaveCount(0);
    await expect(reset).toHaveCount(0);
    await expect(notice).toBeFocused();
    expect(await stored()).toBe(future);
  });
}

test("direct Saved navigation bootstraps the catalog before exposing synthetic labels", async ({ page }) => {
  const at = new Date().toISOString();
  await page.addInitScript(({ key }) => localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, listingIds: ["lst_state-01"] })), { key: favoriteKey });
  const catalogCalls = await mockDemoCatalog(page);
  await page.route("**/api/demo/v2/listings/*", (route) => fulfill(route, response([listing(1, at)], { total: 1 })));
  await page.goto("/demo#saved");
  await expect(page.getByText("Marque Alpha fictive · Modèle Alpha 1 fictif")).toBeVisible();
  expect(catalogCalls()).toBe(1);
});

for (const width of [390, 1440]) {
  test(`Saved retries only the failed favorite at ${width}px`, async ({ page, context }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const at = new Date().toISOString();
    const items = [listing(1, at), listing(2, at)];
    const listingIds = items.map((item) => item.listingId);
    await page.addInitScript(({ key, listingIds }) => {
      localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, listingIds }));
    }, { key: favoriteKey, listingIds });
    await mockDemoCatalog(page);
    const calls: [number, number] = [0, 0];
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/api/demo/v2/listings/*", async (route) => {
      const index = listingIds.indexOf(route.request().url().split("/").pop()!);
      if (index !== 0 && index !== 1) throw new Error("Unexpected favorite read");
      calls[index] += 1;
      if (index === 0 && calls[index] === 1) return fulfill(route, v2Error("read_unavailable"), 503);
      if (index === 0) await held;
      await fulfill(route, response([items[index]]));
    });
    await page.goto("/demo#saved");
    const cards = page.getByRole("region", { name: "Favoris synthétiques" }).getByRole("listitem");
    const first = cards.first();
    const neighbor = cards.nth(1).getByRole("button", { name: "Voir le détail" });
    await expect(first.getByText("Détail indisponible. Le favori est conservé.")).toBeVisible();
    await expect(neighbor).toBeEnabled();
    const retry = first.getByRole("button", { name: "Réessayer la lecture du favori 1" });
    await first.getByRole("button", { name: "Retirer" }).focus();
    await page.keyboard.press("Shift+Tab");
    await expect(retry).toBeFocused();
    const bounds = await retry.boundingBox();
    expect(bounds!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await testInfo.attach(`favori-503-${width}`, { body: await first.screenshot(), contentType: "image/png" });
    await page.keyboard.press("Enter");
    const busy = first.getByRole("button", { name: "Lecture en cours du favori 1" });
    await expect(busy).toBeFocused();
    await expect(busy).toBeDisabled();
    await page.keyboard.press("Enter");
    await expect(neighbor).toBeEnabled();
    release();
    await expect(first.getByRole("button", { name: "Voir le détail" })).toBeFocused();
    await expect(first.getByText("Marque Alpha fictive · Modèle Alpha 1 fictif")).toBeVisible();
    await context.setOffline(true);
    await expect(cards.getByText("Détail non chargé dans cet état.")).toHaveCount(2);
    await expect(cards.getByRole("button", { name: "Retirer" })).toHaveCount(2);
    await expect(cards.getByRole("button", { name: /Réessayer la lecture/ })).toHaveCount(0);
    expect(calls).toEqual([2, 1]);
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), favoriteKey)).toEqual({ schemaVersion: 1, listingIds });
  });
}

test("a favorite retry waits for one of the four active reads", async ({ page }) => {
  const at = new Date().toISOString();
  const items = Array.from({ length: 5 }, (_, i) => listing(i + 1, at));
  const ids = items.map((item) => item.listingId);
  await page.addInitScript(({ key, ids }) => {
    localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, listingIds: ids }));
    const fetch = window.fetch.bind(window);
    let starts = 0;
    window.fetch = (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes("/api/demo/v2/listings/")) document.documentElement.dataset.favoriteStarts = String(++starts);
      return fetch(input, init);
    };
  }, { key: favoriteKey, ids });
  await mockDemoCatalog(page);
  let releaseSecond!: () => void;
  let releaseRest!: () => void;
  let releaseRetry!: () => void;
  const second = new Promise<void>((resolve) => { releaseSecond = resolve; });
  const rest = new Promise<void>((resolve) => { releaseRest = resolve; });
  const retried = new Promise<void>((resolve) => { releaseRetry = resolve; });
  const calls = Array<number>(5).fill(0);
  await page.route("**/api/demo/v2/listings/*", async (route) => {
    const i = ids.indexOf(route.request().url().split("/").pop()!);
    if (i < 0) throw new Error("Unexpected favorite read");
    calls[i] = (calls[i] ?? 0) + 1;
    if (i === 0 && calls[i] === 1) return fulfill(route, v2Error("read_unavailable"), 503);
    if (i === 0) await retried;
    else await (i === 1 ? second : rest);
    await fulfill(route, response([items[i]]));
  });
  try {
    await page.goto("/demo#saved");
    await expect.poll(() => [...calls]).toEqual([1, 1, 1, 1, 1]);
    const card = page.locator(".demo-saved-card").first();
    await card.getByRole("button", { name: /Réessayer la lecture/ }).press("Enter");
    const busy = card.getByRole("button", { name: /Lecture en cours/ });
    await expect(busy).toBeFocused();
    await page.keyboard.press("Enter");
    expect(await page.locator("html").getAttribute("data-favorite-starts")).toBe("5");
    releaseSecond();
    await expect.poll(() => calls[0]).toBe(2);
    releaseRetry();
    await expect(card.getByRole("button", { name: "Voir le détail" })).toBeFocused();
    expect(calls).toEqual([2, 1, 1, 1, 1]);
  } finally {
    releaseRetry();
    releaseSecond();
    releaseRest();
  }
  await expect(page.getByRole("button", { name: "Voir le détail", exact: true })).toHaveCount(5);
});

for (const change of ["removal", "offline", "navigation"]) {
  test(`a late favorite retry is discarded after ${change}`, async ({ page, context }) => {
    const item = listing(1, new Date().toISOString());
    await page.addInitScript(({ key, id }) => localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, listingIds: [id] })), { key: favoriteKey, id: item.listingId });
    await mockDemoCatalog(page);
    let calls = 0;
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    let delivered!: () => void;
    const lateReply = new Promise<void>((resolve) => { delivered = resolve; });
    await page.route("**/api/demo/v2/listings/*", async (route) => {
      calls += 1;
      if (calls === 1) return fulfill(route, v2Error("read_unavailable"), 503);
      if (calls === 2) {
        await held;
        await fulfill(route, response([item]));
        delivered();
        return;
      }
      await fulfill(route, v2Error("not_found"), 404);
    });
    await page.goto("/demo#saved");
    const card = page.locator(".demo-saved-card");
    await card.getByRole("button", { name: /Réessayer la lecture/ }).click();
    await expect.poll(() => calls).toBe(2);
    if (change === "removal") {
      await card.getByRole("button", { name: "Retirer" }).click();
      await page.getByRole("button", { name: "Annuler", exact: true }).click();
    } else if (change === "offline") {
      await context.setOffline(true);
      await expect(card.getByText("Détail non chargé dans cet état.")).toBeVisible();
      await context.setOffline(false);
    } else {
      await page.evaluate(() => { location.hash = "#search"; });
      await expect(card).toHaveCount(0);
      await page.evaluate(() => { location.hash = "#saved"; });
    }
    await expect(card.getByText("Détail indisponible. Le favori est conservé.")).toBeVisible();
    release();
    await lateReply;
    await expect(card.getByRole("button")).toHaveCount(1);
    await expect(card.getByRole("button", { name: "Retirer" })).toBeEnabled();
    expect(calls).toBe(3);
  });
}

test("first, middle and last pages append exactly once", async ({ page }) => {
  const at = new Date().toISOString();
  let pageNumber = 0;
  let releaseMiddle: (() => void) | undefined;
  const heldMiddle = new Promise<void>((resolve) => { releaseMiddle = resolve; });
  await page.route("**/api/demo/v2/search", async (route) => {
    pageNumber += 1;
    if (pageNumber === 2) await heldMiddle;
    const cursor = pageNumber === 1 ? nextCursor("a") : pageNumber === 2 ? nextCursor("b") : undefined;
    await fulfill(route, response([listing(pageNumber, at)], { dataAsOf: at, cursor, total: 3 }));
  });
  await ready(page); await search(page);
  await page.getByRole("button", { name: "Charger plus" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#demo-load-more")).toBeAttached();
  await expect(page.getByRole("button", { name: "Chargement…" })).toBeFocused();
  releaseMiddle?.();
  await expect(page.locator(".demo-result-card")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Charger plus" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".demo-result-card")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Charger plus" })).toHaveCount(0);
  await expect(page.locator("#demo-result-open-2")).toBeFocused();
});

test("a failed continuation preserves acquired results and retries the same cursor", async ({ page }) => {
  const at = new Date().toISOString();
  let attempt = 0;
  await page.route("**/api/demo/v2/search", async (route) => {
    const body = route.request().postDataJSON() as { cursor?: string };
    if (!body.cursor) return fulfill(route, response([listing(1, at)], { dataAsOf: at, cursor: nextCursor("a"), total: 2 }));
    attempt += 1;
    if (attempt === 1) return fulfill(route, v2Error("read_unavailable", requestId), 503);
    await fulfill(route, response([listing(2, at)], { dataAsOf: at, total: 2 }));
  });
  await ready(page); await search(page);
  await page.getByRole("button", { name: "Charger plus" }).click();
  await expect(page.locator(".demo-result-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Réessayer la page" }).click();
  await expect(page.locator(".demo-result-card")).toHaveCount(2);
  expect(attempt).toBe(2);
});

test("changed snapshots and duplicate pages fail closed while keeping current results", async ({ page }) => {
  // Leave clock-skew margin inside the existing 60-second freshness window.
  const at = new Date(Date.now() - 5_000).toISOString();
  for (const mutant of ["changed", "duplicate"] as const) {
    let calls = 0;
    await page.unroute("**/api/demo/v2/search");
    await page.route("**/api/demo/v2/search", async (route) => {
      calls += 1;
      if (calls === 1) return fulfill(route, response([listing(1, at)], { dataAsOf: at, cursor: nextCursor("a"), total: 2 }));
      await fulfill(route, response([listing(mutant === "duplicate" ? 1 : 2, at)], { dataAsOf: at, fixture: mutant === "changed" ? "different-v2" : demoFixtureVersion, total: 2 }));
    });
    await ready(page); await search(page);
    await page.getByRole("button", { name: "Charger plus" }).click();
    await expect(page.locator(".demo-result-card")).toHaveCount(1);
    await expect(page.getByText(/même instant de démonstration/)).toBeVisible();
  }
});

test("a late continuation cannot overwrite a newer filtered search", async ({ page }) => {
  const at = new Date().toISOString();
  let releasePage: (() => void) | undefined;
  const heldPage = new Promise<void>((resolve) => { releasePage = resolve; });
  let initialSearches = 0;
  await page.route("**/api/demo/v2/search", async (route) => {
    const body = route.request().postDataJSON() as { cursor?: string; priceMaxMinor?: number };
    if (body.cursor) {
      await heldPage;
      await fulfill(route, response([listing(2, at)], { dataAsOf: at, total: 2 })).catch(() => {});
      return;
    }
    initialSearches += 1;
    if (initialSearches === 1) await fulfill(route, response([listing(1, at)], { dataAsOf: at, cursor: nextCursor("a"), total: 2 }));
    else await fulfill(route, response([listing(3, at)], { dataAsOf: at, fixture: "ui-new-query-v1", total: 1 }));
  });
  await ready(page); await search(page);
  await page.getByRole("button", { name: "Charger plus" }).click();
  await expect(page.getByText("Chargement de la page suivante…")).toBeVisible();
  await page.getByRole("button", { name: "Modifier les critères" }).click();
  await page.getByLabel("Budget maximum (€)").fill("30000");
  await search(page);
  await expect(page.getByText(/28.000,00/)).toBeVisible();
  releasePage?.();
  await page.waitForTimeout(100);
  await expect(page.getByText(/28.000,00/)).toBeVisible();
  await expect(page.locator(".demo-result-card")).toHaveCount(1);
});

test("disabled runtime keeps Saved recovery local and performs no API request", async ({ page, request }, testInfo) => {
  const disabledBase = (testInfo.config.metadata as { readonly demoDisabledBaseURL?: unknown }).demoDisabledBaseURL;
  expect(typeof disabledBase).toBe("string");
  if (typeof disabledBase !== "string") throw new Error("demoDisabledBaseURL metadata is required");
  await page.addInitScript(({ key }) => {
    localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, listingIds: ["lst_state-01"] }));
  }, { key: favoriteKey });
  let apiCalls = 0;
  page.on("request", (browserRequest) => { if (browserRequest.url().includes("/api/demo/")) apiCalls += 1; });
  await page.goto(`${disabledBase}/demo#saved`);
  await expect(page.locator("main")).toHaveAttribute("data-demo-hydrated", "true");
  await expect(page.getByText(/recherche et le détail sont désactivés/i)).toBeVisible();
  await expect(page.getByText("Favori synthétique 1")).toBeVisible();
  await expect(page.getByText("Détail non chargé dans cet état.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Voir le détail" })).toHaveCount(0);

  await page.getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Aucun élément enregistré" })).toBeVisible();
  await expect(page.locator(".demo-saved-list")).toHaveCount(0);
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), favoriteKey)).toContain('"listingIds":[]');
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByText("Favori synthétique 1")).toBeVisible();
  await page.getByRole("button", { name: "Réinitialiser les favoris" }).click();
  await page.getByRole("button", { name: "Confirmer la réinitialisation" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Aucun élément enregistré" })).toBeVisible();
  await expect(page.locator(".demo-saved-list")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), favoriteKey)).toBeNull();
  expect(apiCalls).toBe(0);

  const disabledProxy = await request.get(`${disabledBase}/api/demo/listings/lst_state-01`);
  expect(disabledProxy.status()).toBe(404);
  await expect(disabledProxy.json()).resolves.toMatchObject({ error: { code: "not_found" } });
  expect(apiCalls).toBe(0);
});
