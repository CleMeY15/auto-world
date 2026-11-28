import { expect, test } from "@playwright/test";

test("imprimer le dossier préparé ou une liste vierge depuis le navigateur", async ({ page, browser, browserName, baseURL }, info) => {
  const urls = ["F1050", "F179", "R49258"].map(id => "https://www.service-public.gouv.fr/particuliers/vosdroits/" + id);
  const external: string[] = [];
  await page.route("**/*", async route => {
    if (new URL(route.request().url()).origin === new URL(baseURL!).origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await page.goto("/importation");
  await page.getByRole("combobox").selectOption("professional");
  await page.getByRole("checkbox", { name: "Facture du professionnel" }).check();
  const print = page.getByRole("button", { name: "Imprimer ou enregistrer en PDF" });

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await print.focus();
    await expect(print).toBeInViewport();
    expect((await print.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await info.attach("screen-" + width, { body: await page.screenshot(), contentType: "image/png" });
  }

  await page.evaluate(() => {
    window.print = () => { document.body.dataset.printed = "yes"; };
  });
  await print.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await expect(page.getByRole("checkbox", { name: "Facture du professionnel" })).toBeChecked();

  await page.emulateMedia({ media: "print", colorScheme: "dark" });
  await expect(page.locator(".import-print-summary")).toHaveText(/Professionnel.*1 sur 6/u);
  await expect(page.locator(".import-item").filter({ hasText: "Facture du professionnel" }).locator(".import-item-state")).toHaveText("Coché");
  await expect(page.getByText("À préparer", { exact: true })).toHaveCount(5);
  await expect(page.locator(".import-resources a")).toHaveCount(3);
  for (const url of urls) {
    const link = page.locator(`a[href="${url}"]`);
    await expect(link).toBeVisible();
    expect(await link.evaluate(el => getComputedStyle(el, "::after").content)).toContain(url);
  }
  await expect(page.locator(".site-header:visible, .site-footer:visible, .private-session-footer:visible, button:visible, select:visible, input:visible")).toHaveCount(0);
  if (browserName === "chromium") {
    await info.attach("dossier", { body: await page.pdf({ format: "A4" }), contentType: "application/pdf" });
  }
  expect(external).toEqual([]);

  const blank = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    const sheet = await blank.newPage();
    await sheet.goto("/importation");
    await sheet.emulateMedia({ media: "print" });
    await expect(sheet.getByText("Liste vierge à compléter à la main", { exact: false })).toBeVisible();
    await expect(sheet.getByText("Justificatif d’achat", { exact: true })).toBeVisible();
    await expect(sheet.getByText("☐", { exact: true })).toHaveCount(6);
    if (browserName === "chromium") {
      await info.attach("liste-vierge", { body: await sheet.pdf({ format: "A4" }), contentType: "application/pdf" });
    }
  } finally {
    await blank.close();
  }
});
