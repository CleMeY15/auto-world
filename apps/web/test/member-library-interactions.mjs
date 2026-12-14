import assert from "node:assert/strict";
import { test } from "node:test";
import { expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const read = "**/acces/collection";
const write = read + "/modifier";
const retry = page => page.getByRole("button", { name: "Réessayer", exact: true });
const available = "Bibliothèque indisponible. Vérifiez votre connexion puis réessayez.";
const conflict = "La sélection a changé ou sa limite est atteinte. Vérifiez la collection actualisée.";

export async function emptySearch(page) {
  await page.goto("/catalogue");
  await page.getByRole("button", { name: "Mes recherches" }).click();
  await expect(page.getByRole("region", { name: "Recherches enregistrées" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enregistrer la recherche" })).toHaveCount(0);
  await expect(page.getByText(/^Appliquez un filtre/)).toBeVisible();
}

export async function memberInteractions(session, serverCommand, scopes, screenshot) {
  async function check(name, run) {
    await test(name, async () => {
      const page = await session();
      page.setDefaultTimeout(5000);
      try { await run(page); } finally { await page.context().close(); }
    });
  }
  await check("catalogue sans critères en mode membre", emptySearch);
  await check("deux transferts successifs dans le même dialogue", async page => {
    const key = "autofindex.catalogue.recherches.v1." + scopes.get(page);
    const rows = ["première", "seconde"].map((name, i) => ({name, criteria: "source=leparking&q=transfert" + i}));
    await page.evaluate(({key, rows}) => globalThis.sessionStorage.setItem(key, JSON.stringify(rows)), {key, rows});
    await page.getByRole("button", {name: "Mes recherches"}).click();
    for (const [i, row] of rows.entries()) {
      const release = Promise.withResolvers();
      const started = Promise.withResolvers();
      if (i === 1) await page.route(write, async route => {
        started.resolve();
        await release.promise;
        await route.continue();
      }, {times:1});
      try {
        await page.getByRole("button", {name: "Transférer une recherche de cet onglet (" + (2 - i) + ")"}).click();
        if (i === 1) {
          await started.promise;
          await expect(page.getByText("Entrée transférée dans votre compte.")).toHaveCount(0);
        }
      } finally { release.resolve(); }
      await expect(page.getByRole("button", {name: "Rouvrir · " + row.name})).toBeVisible();
      await expect.poll(() => page.evaluate(key => globalThis.sessionStorage.getItem(key), key))
        .toBe(i === 0 ? JSON.stringify(rows.slice(1)) : null);
    }
    await expect(page.locator(".member-transfer")).toHaveCount(0);
    for (const row of rows) await serverCommand(page, {op:"removeSearch", criteria:row.criteria});
  });
  for (const issue of ["409", "hors ligne", "réponse perdue"]) {
    await check("avis unique sur les favoris : " + issue, async page => {
      await page.goto("/catalogue/favoris");
      const remove = page.getByRole("button", {name:/Retirer des favoris/}).first();
      await expect(remove).toBeEnabled();
      if (issue === "hors ligne") await page.context().setOffline(true);
      else await page.route(write, async route => {
        if (issue === "409") return route.fulfill({status:409});
        assert.equal((await route.fetch()).status(), 200);
        await route.abort();
      }, {times:1});
      await remove.click();
      const notice = page.locator(".catalogue-favorite-notice");
      const expected = issue === "409" ? conflict : issue === "hors ligne" ? available : "Votre collection a été relue.";
      await expect(notice).toContainText(expected);
      if (issue === "réponse perdue") await serverCommand(page, {op:"addFavorite", id:"lp-ABCD1234"});
      if (issue === "hors ligne") {
        await expect(retry(page)).toBeVisible();
        assert.ok(await notice.evaluate(el => parseFloat(globalThis.getComputedStyle(el).gap) > 0));
        await page.context().setOffline(false);
        await retry(page).click();
        await expect(remove).toBeEnabled();
        await expect(page.getByText(available, {exact:true})).toHaveCount(0);
      } else {
        await expect(page.locator(".favorite-collection [role=status]").filter({hasText: expected})).toHaveCount(1);
        await expect(page.getByText(available, {exact:true})).toHaveCount(0);
      }
    });
  }
  await check("reprise au clavier, cible tactile et axe", async page => {
    await page.route(read, route => route.abort(), {times:1});
    await page.evaluate(() => {
      globalThis.dispatchEvent(new globalThis.Event("blur"));
      globalThis.dispatchEvent(new globalThis.Event("focus"));
    });
    const button = retry(page);
    await expect(button).toBeVisible();
    await button.focus();
    const release = Promise.withResolvers();
    const started = Promise.withResolvers();
    await page.route(read, async route => {
      started.resolve();
      await release.promise;
      await route.abort();
    }, {times:1});
    try {
      await button.press("Enter");
      await started.promise;
      await expect(button).toBeFocused();
      await expect(button).toBeDisabled();
    } finally { release.resolve(); }
    await expect(button).toBeEnabled();
    await expect(button).toBeFocused();
    const box = await button.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, JSON.stringify(box));
    await expect(page.locator(".member-recovery")).toContainText(available);
    await page.screenshot({path:screenshot});
    const axe = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();
    assert.deepEqual(axe.violations.map(item => item.id), []);
    await button.press("Enter");
    await expect(button).toHaveCount(0);
    await expect(page.locator("main#catalogue")).toBeFocused();
    await expect(page.getByRole("button", {name:/^Favori ·/}).first()).toBeEnabled();
  });
  await check("favori désactivé sur la fiche", async page => {
    await page.route(read, route => route.abort());
    await page.goto("/catalogue/" + (1 + parseInt("ABCD1234", 36)) + "?source=leparking");
    const favorite = page.getByRole("button", {name:/^Favori ·/});
    await expect(favorite).toHaveAttribute("aria-disabled", "true");
    await expect(favorite).toHaveCSS("cursor", "not-allowed");
  });
  await check("comparaison conservée pendant la vérification des recherches", async page => {
    await serverCommand(page, {op:"addFavorite", id:"lp-ZZZZ0000"});
    await page.goto("/catalogue/favoris");
    const choices = page.getByRole("checkbox", {name:/Comparer ·/});
    await choices.nth(0).check();
    await choices.nth(1).check();
    await page.getByRole("button", {name:"Comparer", exact:true}).click();
    const table = page.locator("table.favorite-comparison");
    await expect(table).toBeVisible();
    await table.evaluate(el => { el.dataset.beforeRead = "1"; });
    const release = Promise.withResolvers();
    const started = Promise.withResolvers();
    await page.route(read, async route => {
      started.resolve();
      await release.promise;
      await route.continue();
    }, {times:1});
    try {
      await page.getByRole("button", {name:"Mes recherches"}).click();
      await started.promise;
      await expect(table).toHaveAttribute("data-before-read", "1");
    } finally { release.resolve(); }
    await page.getByRole("button", {name:"Fermer"}).click();
    await expect(table).toHaveAttribute("data-before-read", "1");
    await serverCommand(page, {op:"removeFavorite", id:"lp-ZZZZ0000"});
  });
}
