// Uses the loopback private catalogue fixture and two isolated member contexts.
import assert from "node:assert/strict";
import { expect } from "@playwright/test";

import { recoverAfterConfirmation503 } from "./private-favorite-retry.mjs";

export async function checkSharedComparison({ page, browser, viewport, size, base, firstScope, items, inspect, observePerformance, setState }) {
  const favorites = base + "/catalogue/favoris";
  const recipient = await browser.newContext({ viewport, locale: "fr-FR" });
  const recipientScope = "b".repeat(64);
  const prefix = "autofindex.catalogue.favoris.v1.";
  const personal = size === "mobile" ? ["100", "200", "300"] : ["100", "200"];
  const changedItem = items.find(item => item.source_listing_id === (size === "mobile" ? "100" : "300"));
  const currentPrice = changedItem.price_amount_minor;
  const senderIds = size === "mobile" ? ["300", "100", "200"] : ["300", "200"];
  const cookie = value => recipient.addCookies([{ name: "fixture", value, url: base }]);
  async function seed(tab, scope, ids) {
    await tab.evaluate(([key, list]) => globalThis.sessionStorage.setItem(key, JSON.stringify(list)), [prefix + scope, ids]);
    await tab.reload();
  }
  try {
    await page.goto(favorites + "?q=2022&sort=year-asc");
    if (size === "desktop") setState("partial");
    await seed(page, firstScope, ["100", "200", "300"]);
    // Chromium stops collecting LCP at the first keyboard input.
    await expect.poll(() => page.evaluate(() => globalThis.__catalogPerformance.lcp)).toBeGreaterThan(0);
    for (const id of senderIds) await page.getByRole("checkbox", { name: new RegExp("N° " + id + "$") }).press("Space");
    if (size === "desktop") {
      setState("healthy");
      await recoverAfterConfirmation503(page);
    }
    await page.getByRole("button", { name: "Comparer", exact: true }).press("Enter");
    const copy = page.getByRole("button", { name: "Copier le lien membre" });
    await expect(page.getByRole("columnheader")).toHaveText(senderIds.map(id => new RegExp("N° " + id + "$")));
    if (size === "mobile") {
      await page.evaluate(() => Object.defineProperty(globalThis.navigator, "clipboard", { configurable: true,
        value: { writeText: () => Promise.reject(new Error("denied")) } }));
    } else {
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
    }
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Retour aux favoris" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(copy).toBeFocused();
    await page.keyboard.press("Enter");
    let address;
    if (size === "mobile") {
      const field = page.getByRole("textbox", { name: "Lien membre" });
      await expect(field).toBeFocused();
      address = await field.inputValue();
      assert.deepEqual(await field.evaluate(input => [input.selectionStart, input.selectionEnd]), [0, address.length]);
    } else {
      await expect(page.getByRole("status").filter({ hasText: "Lien copié." })).toBeVisible();
      address = await page.evaluate(() => globalThis.navigator.clipboard.readText());
    }
    assert.equal(address, favorites + "?comparer=" + senderIds.join(","));
    await inspect(page, "chromium-" + size + "-share");
    changedItem.price_amount_minor = 1234567;
    await cookie("recipient");
    await recipient.addInitScript(observePerformance);
    const own = await recipient.newPage();
    await own.goto(favorites);
    await seed(own, recipientScope, personal);
    const ownChoice = own.getByRole("checkbox", { name: /N° 200$/ });
    await ownChoice.press("Space");
    // A new tab in the receiving member's context has its own pre-existing favorites.
    const tab = await recipient.newPage();
    await tab.goto(favorites);
    await seed(tab, recipientScope, personal);
    await expect(tab.getByRole("list", { name: "Favoris" }).getByRole("listitem")).toHaveCount(personal.length);
    const personalOrder = ["200", "100"];
    const checkbox = id => tab.getByRole("checkbox", { name: new RegExp("N° " + id + "$") });
    for (const id of personalOrder) await checkbox(id).press("Space");
    await expect(tab.getByRole("button", { name: "Comparer", exact: true })).toBeEnabled();
    const bodies = [];
    tab.on("request", req => {
      if (req.url() === favorites + "/lecture") bodies.push(req.postDataJSON());
    });
    await tab.goto(address);
    const table = tab.getByRole("table");
    await expect(tab.getByRole("heading", { name: "Comparaison reçue" })).toBeFocused();
    await expect(table.getByRole("columnheader")).toHaveText(senderIds.map(id => new RegExp("N° " + id + "$")));
    await expect(table.locator(`td[headers='ad-${changedItem.source_listing_id} priceMinor']`)).toHaveText(/12\s345,67\s€/);
    assert.deepEqual(bodies, [{ scope: recipientScope, ids: senderIds, compare: true }, { scope: recipientScope, ids: [] }]);
    const sourceLink = table.locator("[data-comparison-source]").first();
    await sourceLink.focus();
    await tab.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    await expect(sourceLink).toHaveCount(0);
    await tab.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect(sourceLink).toBeFocused();
    await inspect(tab, "chromium-" + size + "-received");
    if (size === "mobile") {
      const plain = await browser.newPage({ viewport, javaScriptEnabled: false });
      try {
        await plain.context().addCookies([{ name: "fixture", value: "recipient", url: base }]);
        await plain.goto(address);
        await expect(plain.getByText("Activez JavaScript pour afficher le tableau de comparaison.")).toBeVisible();
        await expect(plain.getByText("Vérification des annonces…")).toBeHidden();
        await plain.getByRole("link", { name: "Consulter les annonces sans JavaScript" }).press("Enter");
        await expect(plain).toHaveURL(base + "/catalogue?html=1");
        await expect(plain.getByRole("list", { name: "Annonces Leboncoin" })).toBeVisible();
      } finally {
        await plain.close();
      }
      for (const [state, message] of [["revoked", "plus disponible"], ["partial", "ne peut pas être chargée"]]) {
        setState(state);
        await tab.reload();
        await expect(tab.getByRole("main").getByRole("alert")).toContainText(message);
        await expect(table).toHaveCount(0);
        await expect(tab.getByRole("button", { name: "Copier le lien membre" })).toHaveCount(0);
      }
      setState("healthy");
      // Expire the fixture's session between the admitted rows and the final receipt.
      await tab.route("**/favoris/lecture", async route => {
        const result = await route.fetch();
        if (route.request().postDataJSON().compare) await cookie("expired");
        await route.fulfill({ response: result });
      });
      await tab.reload();
      await expect(tab.getByRole("main").getByRole("alert")).toContainText("session a changé");
      await expect(table).toHaveCount(0);
      await tab.unroute("**/favoris/lecture");
      await cookie("recipient");
      const before = bodies.length;
      await tab.goto(address + "&q=2022");
      await expect(tab.getByText("Ce lien de comparaison est invalide.")).toBeVisible();
      await expect(table).toHaveCount(0);
      assert.equal(bodies.length, before);
    }
    await tab.getByRole("link", { name: "Retour aux favoris" }).press("Enter");
    await expect(tab).toHaveURL(favorites);
    await expect(tab.getByRole("list", { name: "Favoris" }).getByRole("listitem")).toHaveCount(personal.length);
    for (const id of personalOrder) await expect(checkbox(id)).toBeChecked();
    assert.deepEqual(await tab.evaluate(() => ({ ...globalThis.sessionStorage })), { [prefix + recipientScope]: JSON.stringify(personal) });
    await tab.getByRole("button", { name: "Comparer", exact: true }).press("Enter");
    await expect(table.getByRole("columnheader")).toHaveText(personalOrder.map(id => new RegExp("N° " + id + "$")));
    await tab.getByRole("link", { name: "Retour aux favoris" }).press("Enter");
    await expect(tab.getByRole("button", { name: "Comparer", exact: true })).toBeDisabled();
    for (const id of personalOrder) await expect(checkbox(id)).not.toBeChecked();
    await expect(ownChoice).toBeChecked();
    if (size === "mobile") {
      await checkbox("100").press("Space");
      await checkbox("300").press("Space");
      await tab.goto(address);
      await expect(table).toBeVisible();
      setState("revoked");
      await tab.getByRole("link", { name: "Retour aux favoris" }).press("Enter");
      await expect(checkbox("300")).toBeChecked();
      await expect(checkbox("100")).toHaveCount(0);
      await expect(tab.getByText("Sélectionnez 2 ou 3 annonces · 1 sur 3")).toBeVisible();
      await cookie("next-member");
      await tab.reload();
      await expect(tab.getByRole("heading", { name: "Aucun favori" })).toBeVisible();
      assert.deepEqual(await tab.evaluate(() => Object.keys(globalThis.sessionStorage)), []);
    }
  } finally {
    await recipient.close();
    changedItem.price_amount_minor = currentPrice;
    setState("healthy");
  }
}
