// Uses the loopback private catalogue fixture and two isolated member contexts.
import assert from "node:assert/strict";
import { expect } from "@playwright/test";

export async function checkSharedComparison({ page, browser, viewport, size, base, firstScope, items, inspect, observePerformance, setState }) {
  const favorites = base + "/catalogue/favoris";
  const recipient = await browser.newContext({ viewport, locale: "fr-FR" });
  const recipientScope = "b".repeat(64);
  const prefix = "autofindex.catalogue.favoris.v1.";
  const personal = ["100", "200"];
  const currentPrice = items[0].price_amount_minor;
  const senderIds = size === "mobile" ? ["300", "100", "200"] : ["200", "100"];
  const cookie = value => recipient.addCookies([{ name: "fixture", value, url: base }]);
  async function seed(tab, scope, ids) {
    await tab.evaluate(([key, list]) => globalThis.sessionStorage.setItem(key, JSON.stringify(list)), [prefix + scope, ids]);
    await tab.reload();
  }
  try {
    await page.goto(favorites + "?q=2022&sort=year-asc");
    await seed(page, firstScope, ["100", "200", "300"]);
    for (const id of senderIds) await page.getByRole("checkbox", { name: new RegExp("N° " + id + "$") }).press("Space");
    await page.getByRole("button", { name: "Comparer", exact: true }).press("Enter");
    const copy = page.getByRole("button", { name: "Copier le lien membre" });
    await expect(page.getByRole("table")).toBeVisible();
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
    items[0].price_amount_minor = 1234567;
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
    const bodies = [];
    tab.on("request", req => {
      if (req.url() === favorites + "/lecture") bodies.push(req.postDataJSON());
    });
    await tab.goto(address);
    const table = tab.getByRole("table");
    await expect(tab.getByRole("heading", { name: "Comparaison reçue" })).toBeFocused();
    await expect(table.getByRole("columnheader")).toHaveText(senderIds.map(id => new RegExp("N° " + id + "$")));
    await expect(table.locator("td[headers='ad-100 priceMinor']")).toHaveText(/12\s345,67\s€/);
    assert.deepEqual(bodies, [{ scope: recipientScope, ids: senderIds, compare: true }, { scope: recipientScope, ids: [] }]);
    await inspect(tab, "chromium-" + size + "-received");
    if (size === "mobile") {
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
    assert.deepEqual(await tab.evaluate(() => ({ ...globalThis.sessionStorage })), { [prefix + recipientScope]: JSON.stringify(personal) });
    await expect(ownChoice).toBeChecked();
  } finally {
    await recipient.close();
    items[0].price_amount_minor = currentPrice;
    setState("healthy");
  }
}
