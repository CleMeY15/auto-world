import assert from "node:assert/strict";
import { expect } from "@playwright/test";

// Call after image interception and the performance observer are installed.
// setState supports healthy/revoked/partial; revoked/partial affect ID 100.
// pauseDetail holds ID 100 until resume(), exposing started(). All state restored.
export async function checkDirectComparison({ page, base, inspect, name, firstScope, setScope, setState, pauseDetail, items }) {
  const path = base + "/catalogue?q=2022&yearMin=2020&sort=year-asc";
  const choices = page.getByRole("checkbox", { name: /^Comparer ·/ });
  const compare = page.getByRole("button", { name: "Comparer les offres", exact: true });
  const back = page.getByRole("button", { name: "Retour aux résultats", exact: true });
  const table = page.getByRole("table", { name: "Caractéristiques publiées" });
  const saved = () => page.evaluate(() => Object.fromEntries(Object.entries(globalThis.sessionStorage).filter(([key]) => key.startsWith("autofindex.catalogue.favoris.v1."))));
  const old = globalThis.structuredClone(items);
  async function start() {
    await page.goto(path);
    await expect(choices.first()).toBeEnabled();
    await expect(compare).toBeDisabled();
    await choices.nth(0).press("Space");
    await expect(choices.nth(0)).toBeChecked();
    await expect(compare).toBeDisabled();
    await expect(choices.nth(1)).toBeEnabled();
    await choices.nth(1).press("Space");
    await expect(compare).toBeEnabled();
  }
  async function hidden() {
    await page.evaluate(() => {
      Object.defineProperty(globalThis.document, "hidden", { configurable: true, value: true });
      globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
    });
    await expect(table).not.toBeVisible();
  }
  async function visible() {
    await page.evaluate(() => {
      Object.defineProperty(globalThis.document, "hidden", { configurable: true, value: false });
      globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
    });
  }
  try {
    // Fourth offer exercises the maximum without altering shared fixture files.
    items.push({ ...items[2], source_listing_id: "400", source_url: "https://www.leboncoin.fr/ad/voitures/400" });
    await start();
    await page.locator('[name="q"]').first().fill("Brouillon non soumis");
    await choices.last().scrollIntoViewIfNeeded();
    await choices.last().focus();
    const listPosition = await page.evaluate(() => globalThis.scrollY);
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    await expect(choices.last()).not.toBeVisible();
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect(choices.last()).toBeFocused();
    assert.ok(Math.abs((await page.evaluate(() => globalThis.scrollY)) - listPosition) <= 1);
    await expect(page.locator('[name="q"]').first()).toHaveValue("Brouillon non soumis");
    assert.equal(page.url(), path);
    await start();
    await compare.click();
    await expect(table).toBeVisible();
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    await expect(table).not.toBeVisible();
    // Visibility alone must not undo a preceding window blur.
    await page.evaluate(() => {
      for (const hidden of [true, false]) {
        Object.defineProperty(globalThis.document, "hidden", { configurable: true, value: hidden });
        globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
      }
    });
    await page.waitForTimeout(150);
    await expect(table).not.toBeVisible();
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect(table).toBeVisible();
    await hidden();
    const observedPrice = items[0].price_amount_minor;
    items[0].price_amount_minor = observedPrice + 1;
    await visible();
    await expect(table).toBeVisible();
    await expect(table).toContainText(/19\s500,01/);
    await back.click();
    await expect(compare).toBeFocused();
    await expect(choices.nth(0)).toBeChecked();
    await expect(choices.nth(1)).toBeChecked();
    items[0].price_amount_minor = observedPrice;
    // Visible windows also re-check a changed account, without visibility events.
    await compare.click();
    await expect(table).toBeVisible();
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    setScope("b".repeat(64));
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect(compare).toBeVisible();
    await expect(compare).toBeDisabled();
    await expect(table).toHaveCount(0);
    setScope(firstScope);
    await start();
    const storage = await saved();
    await expect(choices.nth(2)).toBeEnabled();
    if (name.includes("-mobile-")) await choices.nth(2).tap();
    else await choices.nth(2).check();
    await expect(choices.nth(3)).toBeDisabled();
    await choices.nth(2).uncheck();
    await expect(choices.nth(3)).toBeEnabled();
    await choices.nth(3).check();
    await expect(compare).toBeEnabled();
    await page.getByRole("button", { name: "Vider la sélection" }).click();
    await expect(compare).toBeDisabled();
    assert.equal(await choices.evaluateAll(nodes => nodes.filter(node => node.checked).length), 0);
    await start();
    await choices.nth(2).check();
    await expect(compare).toBeEnabled();
    await compare.focus();
    await inspect(page, name + "-selection");
    const before = await page.evaluate(() => ({ y: globalThis.scrollY, href: globalThis.location.href }));
    const price = items[0].price_amount_minor;
    items[0].price_amount_minor = 1950027;
    items[0].observed_at = "2026-11-29T15:40:00+00:00";
    await compare.press("Enter");
    await expect(page.getByRole("heading", { name: "Comparaison des offres" })).toBeFocused();
    await expect(table.getByRole("columnheader")).toHaveCount(3);
    assert.ok((await page.getByRole("heading", { name: "Comparaison des offres" }).boundingBox()).y >= 0);
    await expect(table).toContainText(/19\s500,27/);
    await expect(table).toContainText("Prix à confirmer");
    await expect(table).toContainText("Non renseignée");
    await expect(table).toContainText("Observée le 29 nov. 2026");
    await expect(table).toContainText("Exportée le 22 nov. 2026");
    const sources = table.getByRole("link", { name: /Voir l’offre source/ });
    for (let i = 0; i < 3; i++) {
      await expect(sources.nth(i)).toHaveAttribute("href", items[i].source_url);
      await expect(sources.nth(i)).toHaveAttribute("rel", "noopener noreferrer");
      await expect(sources.nth(i)).toHaveAttribute("referrerpolicy", "no-referrer");
      await expect(table.locator("time").nth(i)).toHaveAttribute("datetime", items[i].observed_at);
    }
    assert.deepEqual(await saved(), storage);
    await inspect(page, name);
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 844 });
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await inspect(page, name + "-320-200");
    const region = page.getByRole("region", { name: /Tableau des offres/ });
    await region.focus();
    await region.press("ArrowRight");
    await expect.poll(() => region.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
    await region.evaluate(node => { node.scrollLeft = 0; });
    await region.screenshot({ path: new URL("../test-results/catalogue-prive/" + name + "-320-200-table.png", import.meta.url).pathname });
    await region.evaluate(node => { node.scrollLeft = node.scrollWidth; });
    const bounds = await region.boundingBox();
    for (const label of await table.locator(".comparison-field-label").all()) {
      const box = await label.boundingBox();
      assert.ok(box.x >= bounds.x - 1 && box.x + box.width <= bounds.x + bounds.width + 1, "Field labels stay readable for the last offer");
    }
    await region.screenshot({ path: new URL("../test-results/catalogue-prive/" + name + "-320-200-last.png", import.meta.url).pathname });
    // Position the focused link without leaving a smooth-scroll animation in flight.
    await sources.last().evaluate(node => {
      node.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      node.focus({ preventScroll: true });
    });
    const tablePosition = await page.evaluate(() => {
      const position = { y: globalThis.scrollY, x: globalThis.document.querySelector(".favorite-comparison-scroll").scrollLeft };
      Object.defineProperty(globalThis.document, "hidden", { configurable: true, value: true });
      globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
      return position;
    });
    await expect(table).not.toBeVisible();
    await visible();
    await expect(table).toBeVisible();
    await expect(sources.last()).toBeFocused();
    const restoredTableY = await page.evaluate(() => globalThis.scrollY);
    assert.ok(Math.abs(restoredTableY - tablePosition.y) <= 1, JSON.stringify({ expected: tablePosition, restoredY: restoredTableY, engine: name }));
    assert.ok(Math.abs((await region.evaluate(node => node.scrollLeft)) - tablePosition.x) <= 1);
    await back.click();
    await expect(compare).toBeFocused();
    // Restore viewport before evaluating the original geometry.
    await page.setViewportSize(viewport);
    await page.addStyleTag({ content: "html { font-size: 100% !important; }" });
    await compare.focus();
    await page.evaluate(y => globalThis.scrollTo(0, y), before.y);
    assert.equal(page.url(), before.href);
    await expect(choices.nth(0)).toBeChecked();
    await expect(page.locator('[name="q"]').first()).toHaveValue("2022");
    // Return continuity at unchanged geometry (focus and scroll, no navigation).
    await compare.focus();
    const scroll = await page.evaluate(() => globalThis.scrollY);
    await compare.press("Enter");
    await expect(table).toBeVisible();
    await back.click();
    await expect(compare).toBeFocused();
    assert.equal(await page.evaluate(() => globalThis.scrollY), scroll);
    items[0].price_amount_minor = price;
    // DTO provenance, cardinality and all-or-none response are reader-backed.
    const read = body => page.evaluate(async data => {
      const response = await globalThis.fetch("/catalogue/favoris/lecture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      return { status: response.status, text: await response.text() };
    }, { scope: firstScope, ...body });
    const dto = await read({ ids: ["100", "200"], compare: true });
    assert.equal(dto.status, 200);
    JSON.parse(dto.text).forEach((row, i) => {
      assert.equal(row.sourceUrl, items[i].source_url);
      assert.equal(row.observedAt, items[i].observed_at);
      assert.equal(row.dateKind, items[i].observed_at_kind);
      assert.equal("scope" in row, false);
    });
    for (const ids of [["100"], ["100", "100"], ["100", "200", "300", "400"]]) assert.equal((await read({ ids, compare: true })).status, 400);
    for (const state of ["partial", "revoked"]) {
      await start();
      setState(state);
      const failed = await read({ ids: ["100", "200"], compare: true });
      assert.deepEqual(failed, { status: state === "revoked" ? 409 : 503, text: "" });
      await compare.click();
      await expect(page.locator("main").getByRole("alert")).toContainText(state === "revoked" ? "plus disponible" : "ne peut pas être chargée");
      await expect(table).toHaveCount(0);
      await inspect(page, name + "-" + state);
      if (state === "partial") {
        setState("healthy");
        await page.getByRole("button", { name: "Réessayer la comparaison" }).click();
        await expect(table).toBeVisible();
      } else {
        await back.click();
        await expect(page.locator("#annonce-100")).toHaveCount(0);
        await expect(compare).toBeDisabled();
      }
      setState("healthy");
    }
    await start();
    await page.route("**/catalogue/favoris/lecture", route => route.abort("internetdisconnected"));
    await compare.click();
    await expect(page.locator("main").getByRole("alert")).toContainText("connexion");
    await expect(table).toHaveCount(0);
    await inspect(page, name + "-offline");
    await page.unroute("**/catalogue/favoris/lecture");
    await page.getByRole("button", { name: "Réessayer la comparaison" }).click();
    await expect(table).toBeVisible();
    // Pending read cancelled by return cannot resurrect a late table.
    await start();
    const held = pauseDetail();
    try {
      await compare.click();
      await expect.poll(held.started).toBe(true);
      await expect(page.getByText("Vérification des annonces…")).toBeVisible();
      await inspect(page, name + "-loading");
      await back.click();
      await expect(compare).toBeFocused();
    } finally { held.resume(); }
    await expect(table).toHaveCount(0);
    // A withdrawn comparison can arrive while the return receipt is still pending.
    await start();
    const comparisonReply = Promise.withResolvers(), returnReply = Promise.withResolvers(), returnStarted = Promise.withResolvers();
    await page.route("**/catalogue/favoris/lecture", async route => {
      if (route.request().postDataJSON().compare) {
        await comparisonReply.promise;
        await route.fulfill({ status: 409, body: "" });
      } else {
        returnStarted.resolve();
        await returnReply.promise;
        await route.continue();
      }
    });
    try {
      await compare.click();
      await expect(page.getByText("Vérification des annonces…")).toBeVisible();
      await back.click();
      await returnStarted.promise;
      setState("revoked");
      comparisonReply.resolve();
      await expect(page.locator("main").getByRole("alert")).toContainText("plus disponible");
      returnReply.resolve();
      await expect(compare).toBeVisible();
      await expect(compare).toBeDisabled();
      await expect(page.locator("#annonce-100")).toHaveCount(0);
    } finally {
      comparisonReply.resolve(); returnReply.resolve(); setState("healthy");
      await page.unroute("**/catalogue/favoris/lecture");
    }
    await start();
    const hiddenRead = pauseDetail();
    let hiddenReadResumed = false;
    try {
      await compare.click();
      await expect.poll(hiddenRead.started).toBe(true);
      await hidden();
      setState("revoked");
      await visible();
      hiddenRead.resume();
      hiddenReadResumed = true;
      await expect(page.locator("main").getByRole("alert")).toContainText("plus disponible");
      await back.click();
      await expect(compare).toBeVisible();
      await expect(compare).toBeDisabled();
      await expect(page.locator("#annonce-100")).toHaveCount(0);
    } finally { if (!hiddenReadResumed) hiddenRead.resume(); setState("healthy"); }
    await expect(table).toHaveCount(0);
    // Rotations before the POST and between details and the final receipt.
    for (const when of ["before", "during"]) {
      await start();
      if (when === "before") setScope("b".repeat(64));
      else await page.route("**/catalogue/favoris/lecture", async route => {
        if (route.request().postDataJSON().compare) {
          const response = await route.fetch();
          setScope("b".repeat(64));
          await route.fulfill({ response });
        } else await route.continue();
      });
      await compare.click();
      await expect(page.locator("main").getByRole("alert")).toContainText("session a changé");
      await expect(table).toHaveCount(0);
      await expect(page.locator("#catalogue-results")).toHaveCount(0);
      await page.unroute("**/catalogue/favoris/lecture");
      setScope(firstScope);
    }
    // After display, hiding/return re-reads both the session and result list.
    await start();
    await compare.click();
    await expect(table).toBeVisible();
    await hidden();
    setScope("b".repeat(64));
    setState("revoked");
    await visible();
    await expect(page.locator("#annonce-100")).toHaveCount(0);
    await expect(table).toHaveCount(0);
    setScope(firstScope);
    setState("healthy");
    await start();
    await compare.click();
    await expect(table).toBeVisible();
    setScope("b".repeat(64));
    await back.click();
    await expect(compare).toBeVisible();
    await expect(compare).toBeDisabled();
    await expect(table).toHaveCount(0);
    setScope(firstScope);
    await page.context().addCookies([{ name: "fixture", value: "expired", url: base }]);
    await page.goto(path);
    await expect(page.getByText("Comparaison indisponible pour cette session.")).toBeVisible();
    await expect(choices.first()).toBeDisabled();
    await expect(compare).toBeDisabled();
    await page.context().clearCookies();
    const plain = await page.context().browser().newPage({ javaScriptEnabled: false });
    try {
      await plain.route("https://**/*", route => route.abort());
      await plain.goto(path + "&html=1");
      await expect(plain.getByRole("link", { name: /Peugeot 208/ })).toBeVisible();
      await expect(plain.getByRole("checkbox", { name: /^Comparer ·/ }).first()).toBeDisabled();
      await expect(plain.getByText("Activez JavaScript pour sélectionner et comparer des offres.")).toBeVisible();
    } finally { await plain.close(); }
  } finally {
    items.splice(0, items.length, ...old);
    setScope(firstScope);
    setState("healthy");
    await page.unroute("**/catalogue/favoris/lecture");
    await page.context().clearCookies();
  }
}
