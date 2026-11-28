import assert from "node:assert/strict";
import { URLSearchParams } from "node:url";
import { expect } from "@playwright/test";

export async function checkBrandForm(browser, base, directory, engine) {
  const preserved = { html: "1", q: "2022", yearMin: "2020", sort: "year-desc", limit: "1" };
  const initial = new URLSearchParams({ ...preserved, brand: "Peugeot", model: "208",
    after: "year-desc~2022~100", trail: "first" });
  for (const [size, viewport] of [["mobile", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 900 }]]) {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport });
    try {
      await page.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
      const brand = page.getByRole("combobox", { name: "Marque", exact: true });
      const model = page.getByRole("combobox", { name: "Modèle", exact: true });
      async function apply(select, key, value) {
        await select.focus();
        await page.keyboard.press(key);
        assert.equal(await select.inputValue(), value);
        const submit = select.locator("xpath=ancestor::form").getByRole("button", { name: /Appliquer/ });
        // Reach the submitter in the real tab order, including intervening fields.
        for (let i = 0; i < 10 && !(await submit.evaluate(el => el === el.ownerDocument.activeElement)); i++) {
          await page.keyboard.press("Tab");
        }
        await expect(submit).toBeFocused();
        const [response] = await Promise.all([page.waitForNavigation(), page.keyboard.press("Enter")]);
        assert.equal(response.status(), 200, page.url());
        const query = new URL(page.url()).searchParams;
        for (const [key, value] of Object.entries(preserved)) assert.equal(query.get(key), value, key);
        assert.ok(!query.has("after") && !query.has("trail"));
        return query;
      }

      // Both original failures start from a direct, valid Peugeot / 208 link.
      for (const target of ["", "Renault"]) {
        await page.goto(base + "/catalogue?" + initial);
        assert.equal(await model.inputValue(), "208");
        const query = await apply(brand, target ? "r" : "Home", target);
        assert.equal(query.get("brand") ?? "", target);
        assert.deepEqual([...query.keys()].sort(), [...Object.keys(preserved), "brand"].sort());
        assert.ok(!query.has("model"), query.toString());
        assert.equal(await model.isDisabled(), !target);
      }
      await expect(page.getByRole("link", { name: /Renault Clio/ })).toBeVisible();
      await expect(model).toHaveValue("");
      const refined = await apply(model, "c", "Clio");
      assert.equal(refined.get("brand"), "Renault");
      assert.equal(refined.get("model"), "Clio");
      await expect(page.getByRole("link", { name: "Retirer le filtre Clio" })).toBeVisible();
      await brand.focus();
      assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), true);
      await page.screenshot({ path: new URL(engine + "-" + size + "-native-brand.png", directory).pathname });
      const all = await apply(brand, "Home", "");
      assert.ok(!all.get("brand") && !all.get("model"));
      await expect(model).toBeDisabled();
      assert.equal((await page.goto(base + "/catalogue?html=1&brand=&model=208")).status(), 404);
    } finally { await page.close(); }
  }

  const hydrated = await browser.newPage();
  try {
    await hydrated.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
    await hydrated.goto(base + "/catalogue?" + initial);
    await hydrated.getByRole("button", { name: "Copier le lien de recherche" }).waitFor();
    const brand = hydrated.getByRole("combobox", { name: "Marque", exact: true });
    const model = hydrated.getByRole("combobox", { name: "Modèle", exact: true });
    await brand.press("r");
    await expect(model).toHaveValue("");
    await model.press("c");
    await hydrated.getByRole("button", { name: "Appliquer les filtres" }).press("Enter");
    await expect(hydrated.getByRole("link", { name: "Retirer le filtre Clio" })).toBeVisible();
    const query = new URL(hydrated.url()).searchParams;
    for (const [key, value] of Object.entries(preserved)) assert.equal(query.get(key), value);
    assert.equal(query.get("brand"), "Renault");
    assert.equal(query.get("model"), "Clio");
    assert.ok(!query.has("after") && !query.has("trail"));
  } finally { await hydrated.close(); }
}
