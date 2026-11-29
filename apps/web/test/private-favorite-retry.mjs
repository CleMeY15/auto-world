import { expect } from "@playwright/test";

// The active favorite list starts with row 100 unavailable and 300,200 checked.
export async function recoverAfterConfirmation503(page) {
  const lecture = "**/catalogue/favoris/lecture";
  const retry = page.getByRole("button", { name: "Réessayer" });
  await page.route(lecture, route => route.request().postDataJSON().ids.length
    ? route.continue()
    : route.fulfill({ status: 503, body: "" }));
  try {
    await retry.click();
    await expect(page.getByText(/Vos favoris ne peuvent pas être chargés/)).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Comparer", exact: true })).toHaveCount(0);
  } finally { await page.unroute(lecture); }
  await retry.click();
  for (const id of ["300", "200"]) {
    await expect(page.getByRole("checkbox", { name: new RegExp("N° " + id + "$") })).toBeChecked();
  }
}

export async function checkFavoriteRetry({ page, base, firstScope, size, inspect, setState, setScope }) {
  const favorites = base + "/catalogue/favoris";
  const key = "autofindex.catalogue.favoris.v1." + firstScope;
  const checks = page.getByRole("checkbox");
  const choice = id => page.getByRole("checkbox", { name: new RegExp("N° " + id + "$") });
  const compare = page.getByRole("button", { name: "Comparer", exact: true });
  const retry = page.getByRole("button", { name: "Réessayer" });
  const lecture = "**/catalogue/favoris/lecture";
  async function selectPair() {
    setState("partial");
    await page.goto(favorites);
    await expect(retry).toBeVisible();
    await choice("300").check();
    await choice("200").check();
  }
  async function expectLoading() {
    await expect(page.getByText("Chargement des favoris…")).toBeVisible();
    await expect(checks).toHaveCount(0);
    await expect(compare).toHaveCount(0);
  }
  try {
    await page.goto(favorites);
    await page.evaluate(k => globalThis.sessionStorage.setItem(k, JSON.stringify(["100", "200", "300"])), key);
    await selectPair();
    setState("healthy");
    await retry.click();
    await expect(choice("300")).toBeChecked();
    await expect(choice("200")).toBeChecked();
    await expect(choice("100")).not.toBeChecked();
    await inspect();
    await compare.click();
    await expect(page.getByRole("columnheader")).toHaveText([/N° 300$/, /N° 200$/]);
    if (size !== "mobile") return;

    await selectPair();
    setState("healthy");
    await recoverAfterConfirmation503(page);
    await compare.click();
    await expect(page.getByRole("columnheader")).toHaveText([/N° 300$/, /N° 200$/]);

    for (const state of ["revoked", "partial"]) {
      await selectPair();
      setState(state, "200");
      await retry.click();
      await expect(choice("300")).toBeChecked();
      await expect(choice("100")).not.toBeChecked();
      await expect(choice("200")).toHaveCount(0);
      await expect(page.getByText(/1 sur 3/)).toBeVisible();
      await expect(compare).toBeDisabled();
    }

    // Deliver the detail response only after the gateway has rotated its scope.
    await selectPair();
    await page.route(lecture, async route => {
      if (!route.request().postDataJSON().ids.length) return route.continue();
      const response = await route.fetch();
      setScope("b".repeat(64));
      await route.fulfill({ response });
    });
    await retry.click();
    await expect(page.getByText(/Votre session a changé/)).toBeVisible();
    await expect(checks).toHaveCount(0);
    await expect(compare).toHaveCount(0);
    await page.unroute(lecture);

    // An admitted receipt arriving after the tab was suspended cannot publish rows.
    setScope(firstScope);
    await selectPair();
    let receiptReady = false;
    const release = Promise.withResolvers();
    await page.route(lecture, async route => {
      if (route.request().postDataJSON().ids.length) return route.continue();
      const response = await route.fetch();
      receiptReady = true;
      await release.promise;
      await route.fulfill({ response });
    });
    try {
      await retry.click();
      await expectLoading();
      await expect.poll(() => receiptReady).toBe(true);
      await expectLoading();
      await page.evaluate(() => {
        Object.defineProperty(globalThis.document, "hidden", { configurable: true, value: true });
        globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
      });
      const finished = page.waitForEvent("requestfinished", req => req.url().endsWith("/favoris/lecture"));
      release.resolve();
      await finished;
      await page.evaluate(() => new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))));
      await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
      setScope("b".repeat(64));
      await page.evaluate(() => {
        delete globalThis.document.hidden;
        globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
      });
      await expect(page.getByRole("heading", { name: "Aucun favori" })).toBeVisible();
    } finally { release.resolve(); }
  } finally {
    await page.unroute(lecture);
    setScope(firstScope);
    setState("healthy");
    await page.evaluate(k => globalThis.sessionStorage.removeItem(k), key);
  }
}
