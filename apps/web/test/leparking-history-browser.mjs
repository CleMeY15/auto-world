import assert from "node:assert/strict";
import { join } from "node:path";
import { expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { historyFixture, parkingHistory } from "./fixtures/private-catalog.mjs";

export async function checkPriceHistory(browser, base, evidence, svg, images) {
  const engine = browser.browserType().name();
  const url = base + "/catalogue/1?source=leparking";
  const relay = base + "/catalogue/apercu?facet=historique&id=lp-00000000";
  const original = process.env.AUTOFIND_PRICE_HISTORY;
  try {
    for (const width of [390, 1440]) {
      const viewport = { width, height: width === 390 ? 844 : 900 };
      const context = await browser.newContext({ viewport, locale: "fr-FR", colorScheme: width === 390 ? "dark" : "light" });
      const page = await context.newPage();
      const errors = [];
      const requests = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("request", req => { if (req.url().includes("facet=historique")) requests.push(req.url()); });
      await page.route("**/*", route => {
        if (route.request().url().startsWith(base + "/")) return route.continue();
        if (images.includes(route.request().url())) return route.fulfill({ contentType: "image/svg+xml", body: svg });
        return route.abort();
      });
      const section = page.getByRole("region", { name: "Historique du prix" });
      const status = section.getByRole("status");
      const summary = section.locator("summary");
      const rows = section.getByRole("listitem");
      const facts = page.locator(".catalogue-detail-summary .catalogue-facts");
      const top = () => facts.evaluate(element => element.getBoundingClientRect().top + globalThis.scrollY);
      const path = name => join(evidence, engine + "-" + width + "-historique-" + name + ".png");
      async function inspect(name) {
        if (width === 1440) await page.locator("html").evaluate(root => { root.dataset.awTheme = "light"; });
        assert.ok(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
        const audit = await new AxeBuilder({ page }).include(".price-history")
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        assert.deepEqual(audit.violations.map(v => v.id), []);
        await page.locator(".catalogue-detail-summary").screenshot({ path: path(name) });
      }
      async function open(reply, expectedStatus = 200) {
        historyFixture.reply = reply;
        const response = page.waitForResponse(relay);
        assert.equal((await page.goto(url)).status(), 200);
        assert.equal((await response).status(), expectedStatus);
        await expect(page.getByRole("heading", { name: "Peugeot 208 Allure" })).toBeVisible();
        await expect(page.locator(".catalogue-detail-price")).toHaveText("18 900 €");
        await expect(page.getByText("Ancien prix déclaré par le vendeur 19 900 €")).toBeVisible();
      }

      delete process.env.AUTOFIND_PRICE_HISTORY;
      historyFixture.requests.length = 0;
      await page.goto(url);
      await expect(section).toHaveCount(0);
      assert.deepEqual(requests, []);
      assert.deepEqual(historyFixture.requests, []);

      process.env.AUTOFIND_PRICE_HISTORY = "1";
      const pending = Promise.withResolvers();
      await page.route(relay, async route => { await pending.promise; await route.continue(); }, { times: 1 });
      historyFixture.reply = parkingHistory();
      await page.goto(url);
      await expect(status).toHaveText("Chargement de l’historique…");
      await expect(page.getByRole("link", { name: /Voir l'annonce sur Le Parking/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /Favori · Peugeot/ })).toBeEnabled();
      const before = await top();
      await section.screenshot({ path: path("chargement") });
      pending.resolve();
      await expect(status).toHaveText("Baisse de 1 400 € depuis le 2 décembre 2026");
      assert.equal(await top(), before, "history must not move listing facts");
      assert.deepEqual(requests, [relay]);
      assert.deepEqual(historyFixture.requests, ["/internal/leparking/lp-00000000/historique"]);
      await summary.focus();
      await summary.press("Enter");
      await expect(section.getByRole("list", { name: "Prix observés par AutoFindex" })).toBeVisible();
      await expect(rows.locator("strong")).toHaveText(["20 300 €", "19 500 €", "18 900 €"]);
      await expect(rows.locator("time")).toHaveText([/2 déc.*09:00/u, /2 déc.*17:00/u, /3 déc.*01:00/u]);
      await inspect("baisse");
      await section.evaluate(root => root.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.screenshot({ path: path("fiche") });
      await page.locator("html").evaluate(root => root.style.setProperty("font-size", "200%", "important"));
      await inspect("200");
      await summary.press("Space");
      await expect(rows.first()).not.toBeVisible();

      await open(parkingHistory([18900]));
      await expect(status).toHaveText("Prix inchangé depuis le 2 décembre 2026");
      await inspect("stable");
      await open(parkingHistory([17500, null, 18900]));
      await expect(status).toHaveText("Hausse de 1 400 € depuis le 2 décembre 2026");
      await summary.click();
      await expect(rows.nth(1)).toContainText("Prix non renseigné");
      await inspect("hausse");
      await open(parkingHistory(Array.from({ length: 50 }, (_, i) => 18949 - i), true));
      await expect(summary).toContainText("50 derniers relevés");
      await expect(status).toHaveText("Baisse de 49 € depuis le 2 décembre 2026");
      await summary.press("Enter");
      await expect(rows).toHaveCount(50);
      await rows.first().evaluate(item => item.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.screenshot({ path: path("tronque") });
      await expect(section.getByText(/changements plus anciens/)).toBeVisible();

      await open(parkingHistory([]));
      await expect(status).toHaveText("Aucun changement de prix relevé par AutoFindex.");
      await expect(section.locator("details, ol, a")).toHaveCount(0);
      await inspect("vide");

      await open(404, 404);
      await expect(status).toHaveText("Cette annonce n’est plus disponible.");
      await expect(summary).toHaveCount(0);
      const back = section.getByRole("link", { name: "Retour aux annonces" });
      await expect(back).toBeVisible();
      await expect(back).toHaveAttribute("href", "/catalogue");
      await inspect("retrait");
      for (const reply of [503, parkingHistory([], true), "timeout"]) {
        await open(reply, 503);
        await expect(status).toHaveText("Historique momentanément indisponible.");
        await expect(summary).toHaveCount(0);
      }
      await inspect("indisponible");
      await page.locator("html").evaluate(root => root.style.setProperty("font-size", "200%", "important"));
      assert.equal(await page.locator("html").evaluate(root => globalThis.getComputedStyle(root).fontSize), "32px");
      const enlarged = await top();
      historyFixture.reply = parkingHistory();
      await section.getByRole("button", { name: "Réessayer" }).press("Enter");
      await expect(status).toContainText("Baisse de 1 400 €");
      assert.equal(await top(), enlarged, "retry at 200% must not move listing facts");
      assert.deepEqual(errors, []);
      await context.close();

      const native = await browser.newPage({ javaScriptEnabled: false, viewport });
      await native.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
      const reads = historyFixture.requests.length;
      await native.goto(url);
      await expect(native.locator(".catalogue-detail-price")).toHaveText("18 900 €");
      await expect(native.locator(".catalogue-facts")).toBeVisible();
      await expect(native.locator(".price-history")).toBeHidden();
      assert.equal(historyFixture.requests.length, reads);
      await native.close();
      console.log(engine, width, "historique OK, déplacement des caractéristiques 0 px, 7 audits axe");
    }
  } finally {
    if (original === undefined) delete process.env.AUTOFIND_PRICE_HISTORY;
    else process.env.AUTOFIND_PRICE_HISTORY = original;
  }
}
