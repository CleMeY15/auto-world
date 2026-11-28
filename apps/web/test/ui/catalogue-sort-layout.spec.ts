import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SortResults } from "../../src/app/catalogue/filters";

test.use({ javaScriptEnabled: false });

test("a long sort choice fits before the native GET submission", async ({ page }, testInfo) => {
  const criteria = {
    brand: "Peugeot", sort: "observed-desc", html: 1, limit: 5,
    after: "observed-desc~1700000000000000~123", trail: ["first"],
  } as const;
  const form = renderToStaticMarkup(createElement(SortResults, { criteria }));
  const styles = await Promise.all([
    import.meta.resolve("@auto-world/design-system/styles.css"),
    new URL("../../src/app/site.css", import.meta.url),
    new URL("../../src/app/catalogue/catalogue.css", import.meta.url),
  ].map(file => readFile(new URL(file), "utf8")));
  const url = "http://catalogue.invalid/catalogue";
  await page.route(url + "**", route => route.fulfill({ contentType: "text/html; charset=utf-8", body:
    `<!doctype html><html lang="fr" data-aw-theme="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <style>${styles.join("\n")} @media (width:320px) { html { font-size:200%; } }</style><main class="site-container catalogue-width catalogue-main">
    <div class="catalogue-list-heading"><h2>Résultats de recherche</h2><span>1 annonce affichée</span>${form}</div></main></html>` }));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(url);
  const sort = page.getByRole("combobox", { name: "Trier par" });
  const apply = page.getByRole("button", { name: "Appliquer le tri" });
  await page.locator("main").screenshot({ path: testInfo.outputPath("desktop.png") });
  const desktop = (await sort.boundingBox())!;
  const button = (await apply.boundingBox())!;
  expect(desktop.x + desktop.width).toBeLessThanOrEqual(button.x);
  expect(Math.abs(desktop.y + desktop.height / 2 - button.y - button.height / 2)).toBeLessThan(1);

  await page.setViewportSize({ width: 320, height: 800 });
  await page.keyboard.press("Tab");
  await expect(sort).toBeFocused();
  await page.keyboard.press("End");
  await expect(sort).toHaveValue("observed-asc");
  await page.locator("main").screenshot({ path: testInfo.outputPath("mobile-200.png") });

  // Measure the space the selected text needs at the control's actual font and content width.
  const fit = await sort.evaluate((select: HTMLSelectElement) => {
    const css = getComputedStyle(select);
    const probe = document.createElement("span");
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:normal;overflow-wrap:anywhere";
    probe.style.font = css.font;
    probe.style.width = (select.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)) + "px";
    probe.textContent = select.selectedOptions[0]!.text;
    document.body.append(probe);
    const needed = probe.getBoundingClientRect().height;
    probe.remove();
    return {
      needed, available: select.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom),
      pageWidth: document.documentElement.scrollWidth,
    };
  });
  expect(fit.available + 1, JSON.stringify(fit)).toBeGreaterThanOrEqual(fit.needed);
  expect(fit.pageWidth).toBe(320);
  const mobile = (await sort.boundingBox())!;
  const mobileButton = (await apply.boundingBox())!;
  expect(mobile.y + mobile.height).toBeLessThanOrEqual(mobileButton.y);
  expect(Math.min(mobileButton.height, mobile.height)).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Tab");
  await expect(apply).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/sort=observed-asc/);
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({
    brand: "Peugeot", html: "1", limit: "5", sort: "observed-asc",
  });
});
