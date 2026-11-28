// Run via the private catalogue fixture server with --favorite-comparison.
import assert from "node:assert/strict";
import { expect } from "@playwright/test";

export async function checkComparison({ page, base, inspect, name, firstScope, setScope, setState, pauseDetail, items, checkRecovery }) {
  const query = "?sort=year-asc&q=2022&after=year-asc%7E2022%7E100&limit=1&trail=first";
  const favorites = base + "/catalogue/favoris" + query;
  const key = "autofindex.catalogue.favoris.v1." + firstScope;
  const checks = page.getByRole("checkbox", { name: /^Comparer ·/ });
  const compare = page.getByRole("button", { name: "Comparer", exact: true });
  const table = page.getByRole("table", { name: "Caractéristiques publiées" });
  const returnLink = page.getByRole("link", { name: "Retour aux favoris" });
  const originalPrice = items[0].price_amount_minor;
  const otherPrice = items[2].price_amount_minor;
  async function select(count) {
    await expect(checks).toHaveCount(3);
    await expect(compare).toBeDisabled();
    for (let i = 0; i < count; i++) await checks.nth(i).check();
  }
  async function verifyClosed() {
    await expect(table).toHaveCount(0);
    await expect(checks).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Retirer/ })).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/Peugeot|Renault|Citroën/u);
  }
  try {
    await page.goto(favorites);
    await page.evaluate(k => globalThis.sessionStorage.setItem(k, JSON.stringify(["100", "200", "300"])), key);
    await page.reload();
    await select(3);
    items[0].price_amount_minor = 1950027; // Re-admission must use the current published cents.
    items[2].price_amount_minor = 1950026;
    await compare.click();
    await expect(page.getByRole("heading", { name: "Comparaison des favoris" })).toBeFocused();
    await expect(table.getByRole("columnheader")).toHaveText([/Peugeot 208/, /Renault Clio/, /Citroën C3/]);
    await expect(table.locator("tbody").nth(0).locator("td")).toHaveText([/19\s500,27\s€/, "Prix à confirmer", /19\s500,26\s€/]);
    await expect(table.locator("tbody").nth(1).locator("td")).toHaveText(["2022", "2022", "2022"]);
    await expect(table.locator("tbody").nth(2).locator("td")).toHaveText([/38\s700\s?km/, "Non renseigné", /50\s200\s?km/]);
    await expect(table.locator("tbody").nth(3).locator("td")).toHaveText(["Diesel", "Non renseignée", "Diesel"]);
    await expect(table.locator("tbody th")).toHaveText([/Valeurs différentes · Données incomplètes/, /Valeurs identiques/,
      /Valeurs différentes · Données incomplètes/, /Données incomplètes/]);
    await inspect(page, name);
    await returnLink.click();
    await expect(page).toHaveURL(favorites);
    await expect(compare).toBeDisabled();
    await page.getByRole("link", { name: "Retour aux annonces" }).click();
    await expect(page).toHaveURL(base + "/catalogue" + query);
    await expect(page.getByRole("link", { name: /Renault Clio/ })).toBeVisible();
    if (!checkRecovery) return;
    await page.getByRole("link", { name: "Favoris", exact: true }).click();
    for (const state of ["revoked", "partial"]) {
      await select(2);
      setState(state);
      await compare.click();
      await expect(page.locator("main").getByRole("alert")).toContainText(state === "revoked" ? "plus disponible" : "ne peut pas être chargée");
      await verifyClosed();
      setState("healthy");
      await returnLink.click();
    }
    await select(2);
    await compare.click();
    await expect(table.getByRole("columnheader")).toHaveCount(2);
    await returnLink.click();
    await select(2);
    // Closing a pending admission destroys its selection and cannot restore a late table.
    const delayed = pauseDetail();
    try {
      await compare.click();
      await expect.poll(delayed.started).toBe(true);
      await returnLink.click();
    } finally { delayed.resume(); }
    await expect(compare).toBeDisabled();
    await expect(table).toHaveCount(0);
    await select(2);
    // Rotate the gateway scope after the detail response, before the final scope receipt.
    await page.route("**/catalogue/favoris/lecture", async route => {
      if (route.request().postDataJSON().compare) {
        const response = await route.fetch();
        assert.equal(response.status(), 200);
        setScope("b".repeat(64));
        await route.fulfill({ response });
      } else await route.continue();
    });
    await compare.click();
    await expect(page.locator("main").getByRole("alert")).toContainText("session a changé");
    await verifyClosed();
    await returnLink.click();
    await expect(page.getByRole("heading", {name:"Aucun favori"})).toBeVisible();
    assert.equal(await page.evaluate(k => globalThis.sessionStorage.getItem(k), key), null);
  } finally {
    items[0].price_amount_minor = originalPrice;
    items[2].price_amount_minor = otherPrice;
    setState("healthy");
    setScope(firstScope);
  }
}
