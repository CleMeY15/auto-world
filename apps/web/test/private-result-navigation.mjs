import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";

export async function checkResultNavigation({ page, base, mode, reads, inspect, checkHtml }) {
  const link = name => page.getByRole("link", { name, exact: true });
  const initial = base + "/catalogue?yearMin=2022&limit=2&q=%32%30%32%32&sort=price-asc";
  const firstPage = initial + "#catalogue";
  const back = link("Retour aux annonces");
  const nav = page.getByRole("navigation", { name: "Annonces de cette page" });
  const next = link("Annonce suivante");
  const previous = link("Annonce précédente");

  await page.goto(initial);
  // Wait for the browser to preserve the exact encoding of this pasted search.
  const first = page.getByRole("link", { name: /Citroën C3/ });
  await expect(first).toHaveAttribute("href", /q=%32%30%32%32/);
  // Add the fragment after hydration, using the actual skip link.
  await link("Aller au contenu").press("Enter");
  await expect(page).toHaveURL(firstPage);
  const before = reads.length;
  const chromium = page.context().browser().browserType().name() === "chromium";
  const listTimeOrigin = chromium ? await page.evaluate(() => globalThis.performance.timeOrigin) : undefined;
  await first.press("Enter");
  await expect(nav).toContainText("Annonce 1 sur 2");
  await expect(previous).toHaveCount(0);
  let detailSample;
  if (chromium) {
    const detailUrl = base + "/catalogue/300" + new URL(initial).search + "&parcours=300,100#catalogue";
    await expect(page).toHaveURL(detailUrl);
    // A same-document URL change keeps the list's paint observer and navigation entry.
    detailSample = await page.evaluateHandle(({ listTimeOrigin, detailUrl }) => {
      const { performance } = globalThis;
      const entry = performance.getEntriesByType("navigation")[0];
      const expected = new URL(detailUrl);
      expected.hash = "";
      const loaded = entry && new URL(entry.name);
      if (loaded) loaded.hash = "";
      if (performance.timeOrigin === listTimeOrigin || loaded?.href !== expected.href) {
        throw new Error("Result navigation did not load the detail document: " + JSON.stringify({
          expected: expected.href, navigation: entry?.name, listTimeOrigin, timeOrigin: performance.timeOrigin,
        }));
      }
      return globalThis.__catalogPerformance;
    }, { listTimeOrigin, detailUrl });
    try {
      await expect.poll(() => page.evaluate(sample => sample.lcp, detailSample)).toBeGreaterThan(0);
    } catch (cause) {
      const diagnostic = await page.evaluate(() => {
        const { document, location, performance } = globalThis;
        const entries = type => performance.getEntriesByType(type).map(({ name, startTime }) => ({ name, startTime }));
        const observer = new globalThis.PerformanceObserver(() => {});
        observer.observe({ type: "largest-contentful-paint", buffered: true });
        const bufferedLcp = observer.takeRecords().map(entry => entry.startTime);
        observer.disconnect();
        return {
          url: location.href, timeOrigin: performance.timeOrigin, navigation: entries("navigation"),
          readyState: document.readyState, visibility: document.visibilityState,
          visibilityChanges: entries("visibility-state"), paints: entries("paint"), firstInput: entries("first-input"),
          bufferedLcp, observed: globalThis.__catalogPerformance,
        };
      });
      throw new Error("Result navigation LCP before Mes recherches: " +
        JSON.stringify({ from: firstPage, expected: detailUrl, viewport: page.viewportSize(), ...diagnostic }), { cause });
    }
  }
  const savedSearches = page.getByRole("dialog", { name: "Mes recherches" });
  await page.getByRole("button", { name: "Mes recherches" }).click();
  await expect(savedSearches.getByText("Aucune recherche enregistrée.")).toBeVisible();
  await savedSearches.press("Escape");
  await expect(savedSearches).toBeHidden();
  await next.focus();
  await inspect(detailSample);
  await detailSample?.dispose();
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  // Only hydrated links can carry the original fragment into the next document.
  await expect(next).toHaveAttribute("href", /q=%32%30%32%32.*#catalogue$/);
  await next.press("Enter");
  await expect(nav).toContainText("Annonce 2 sur 2");
  await expect(next).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Peugeot 208" })).toBeVisible();
  await expect(previous).toHaveAttribute("href", /q=%32%30%32%32.*#catalogue$/);
  await previous.click();
  await expect(nav).toContainText("Annonce 1 sur 2");
  mode("partial");
  await expect(next).toHaveAttribute("href", /q=%32%30%32%32.*#catalogue$/);
  await next.click();
  await expect(page.getByRole("heading", { name: "Annonce indisponible" })).toBeVisible();
  mode("healthy");
  await expect(link("Réessayer")).toHaveAttribute("href", /q=%32%30%32%32.*#catalogue$/);
  await link("Réessayer").click();
  await expect(page.getByRole("heading", { name: "Peugeot 208" })).toBeVisible();
  assert.deepEqual(reads.slice(before), ["300", "100", "300", "100", "100"]);
  await expect(back).toHaveAttribute("href", /q=%32%30%32%32.*#catalogue$/);
  await back.click();
  await expect(page).toHaveURL(firstPage);
  const peugeot = page.getByRole("link", { name: /Peugeot 208/ });
  await expect(peugeot).toBeFocused();
  await peugeot.press("Enter");
  const beforeReload = reads.length;
  mode("revoked");
  assert.equal((await page.reload()).status(), 404);
  await expect(page.getByRole("heading", { name: "Annonce introuvable" })).toBeVisible();
  await expect(page.getByText("Peugeot 208")).toHaveCount(0);
  assert.deepEqual(reads.slice(beforeReload), ["100"]);
  await expect(back).toHaveAttribute("href", firstPage.slice(base.length));
  await back.click();
  await expect(page).toHaveURL(firstPage);
  await expect(peugeot).toHaveCount(0);
  await expect(page.getByRole("main")).toBeFocused();
  mode("healthy");
  await page.reload();
  await link("Page suivante").click();
  const secondPage = page.url();
  assert.ok(new URL(secondPage).searchParams.has("after"));
  await page.getByRole("link", { name: /Renault Clio/ }).click();
  await expect(nav).toContainText("Annonce 1 sur 1");
  await expect(nav.getByRole("link")).toHaveCount(0);
  await back.click();
  await expect(page).toHaveURL(secondPage);

  await page.goto(base + "/catalogue/100");
  await expect(nav).toHaveCount(0);
  await page.getByRole("button", { name: "Favori · Peugeot 208" }).click();
  await link("Favoris").click();
  await link("Peugeot 208").click();
  await expect(link("Retour aux favoris")).toHaveAttribute("href", "/catalogue/favoris");
  await expect(nav).toHaveCount(0);
  const invalid = base + "/catalogue/100?limit=02&parcours=100,300";
  const beforeInvalid = reads.length;
  assert.equal((await page.goto(invalid)).status(), 404);
  assert.equal(reads.length, beforeInvalid);
  await expect(nav).toHaveCount(0);
  await expect(link("Revenir au catalogue")).toHaveAttribute("href", "/catalogue");
  if (checkHtml) {
    const plain = await page.context().browser().newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    try {
      await plain.route("https://**/*", route => route.abort());
      await plain.goto(base + "/catalogue?html=1&limit=2");
      await plain.getByRole("link", { name: /Peugeot 208/ }).click();
      await plain.getByRole("link", { name: "Annonce suivante" }).click();
      mode("revoked");
      const [removed] = await Promise.all([plain.waitForNavigation(), plain.getByRole("link", { name: "Annonce précédente" }).click()]);
      assert.equal(removed.status(), 404);
      assert.match(removed.headers()["cache-control"], /no-store/);
      assert.equal(new URL(plain.url()).pathname, "/catalogue/100");
      await expect(plain.getByRole("heading", { name: "Annonce introuvable" })).toBeVisible();
      await expect(plain.getByRole("main")).not.toContainText("Peugeot");
      await plain.screenshot({ path: fileURLToPath(new URL("../test-results/catalogue-prive/withdrawn-html.png", import.meta.url)) });
      await expect(plain.getByRole("link", { name: "Retour aux annonces" })).toHaveAttribute("href", "/catalogue?html=1&limit=2");
      await plain.getByRole("link", { name: "Annonce suivante" }).click();
      await expect(plain.getByRole("heading", { name: "Renault Clio" })).toBeVisible();
      await plain.getByRole("link", { name: "Retour aux annonces" }).click();
      await expect(plain).toHaveURL(base + "/catalogue?html=1&limit=2");
      assert.equal((await plain.goto(invalid)).status(), 404);
      await plain.getByRole("link", { name: "Revenir au catalogue" }).click();
      await expect(plain).toHaveURL(base + "/catalogue");
    } finally {
      mode("healthy");
      await plain.close();
    }
  }
  for (const url of ["/catalogue/100?limit=1", "/catalogue/100?limit=1&parcours=100,300"]) {
    await page.goto(base + url);
    await expect(nav).toHaveCount(0);
    await expect(back).toHaveAttribute("href", "/catalogue?limit=1");
  }
}
