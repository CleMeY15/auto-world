import assert from "node:assert/strict";
import { expect } from "@playwright/test";

// Called in all four engine/viewport combinations by the private catalogue runner.
// page has PNG interception + Chromium observePerformance already installed.
// inspect(page, name) enforces existing axe/overflow/LCP/CLS thresholds and captures.
// setPrice(price) replaces ONLY fixture 100's price; setState uses healthy/revoked/partial.
export async function checkDecisionBudget({ page, browser, viewport, base, name, inspect, firstScope, setScope, setState, setPrice, directory }) {
  const context = page.context();
  context.setDefaultTimeout(10000);
  const path = "/catalogue/100?parcours=100,200,300";
  const budget = page.getByRole("region", { name: "Préparer mon budget" });
  const estimates = budget.locator(".decision-estimates");
  const seller = budget.getByRole("textbox", { name: "Frais vendeur (EUR)", exact: true });
  const transport = budget.getByRole("textbox", { name: "Transport et assurance de transit (EUR)", exact: true });
  const subtotal = budget.locator(".decision-totals > div").nth(1).locator("dd");
  const open = async () => {
    if (!(await estimates.evaluate(el => el.open))) await estimates.locator("summary").click();
    await expect(seller).toBeEnabled();
  };
  const visibility = hidden => page.evaluate(value => {
    Object.defineProperty(globalThis.document, "hidden", { configurable: true, value });
    globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
  }, hidden);
  try {
    // Hydration can finish while the first gallery image still delays window.load.
    // Initial pageshow is not a return from another session or a BFCache restore.
    let releasePhoto;
    const photoGate = new Promise(resolve => { releasePhoto = resolve; });
    const delayedPhoto = async route => { await photoGate; await route.fallback(); };
    const initialReceipts = [];
    const receiptRequest = request => {
      if (request.url().endsWith("/catalogue/favoris/lecture")) initialReceipts.push(request.method());
    };
    await page.route("https://img.leboncoin.fr/**", delayedPhoto);
    page.on("request", receiptRequest);
    try {
      await page.goto(base + path, { waitUntil: "domcontentloaded" });
      await open();
      await seller.fill("31,25");
      assert.notEqual(await page.evaluate(() => globalThis.document.readyState), "complete");
      await page.route("**/catalogue/favoris/lecture", route => route.abort());
      await page.evaluate(() => {
        globalThis.__decisionPageShown = false;
        globalThis.addEventListener("pageshow", () => { globalThis.__decisionPageShown = true; }, { once: true });
      });
      releasePhoto();
      await page.waitForFunction(() => globalThis.__decisionPageShown);
      await page.evaluate(() => new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))));
      assert.deepEqual(initialReceipts, [], "Initial pageshow must not add a session request");
      await expect(seller).toBeEnabled();
      await expect(seller).toHaveValue("31,25");
    } finally {
      releasePhoto();
      await page.unroute("https://img.leboncoin.fr/**", delayedPhoto);
      await page.unroute("**/catalogue/favoris/lecture");
      page.off("request", receiptRequest);
    }
    await page.goto(base + path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Peugeot 208");
    await expect(budget).toBeVisible();
    assert.equal(await estimates.evaluate(el => el.open), false);
    await expect(budget).toContainText("6 inconnus");
    await expect(page.locator(".decision-evidence")).toContainText("pas nécessairement la dernière observation");
    assert.equal(await page.getByRole("link", { name: "Voir l’annonce sur Leboncoin" }).getAttribute("href"), "https://www.leboncoin.fr/ad/voitures/100");
    assert.equal(await budget.getByRole("link").getAttribute("href"), "/importation");
    await inspect(page, name + "-decision-initial");
    await page.screenshot({ fullPage: true, path: new URL(name + "-decision-overview.png", directory).pathname });
    await budget.evaluate(el => el.scrollIntoView({ block: "start" }));
    await inspect(page, name + "-decision-summary");
    await estimates.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(seller).toBeEnabled();
    await page.keyboard.press("Tab");
    await expect(seller).toBeFocused();
    const storageBefore = await page.evaluate(() => [JSON.stringify(globalThis.sessionStorage), JSON.stringify(globalThis.localStorage)]);
    const writes = [];
    const onRequest = request => { if (request.method() !== "GET") writes.push(request.url()); };
    page.on("request", onRequest);
    await seller.fill("1234567.890");
    await expect(subtotal).toHaveText("À corriger");
    await seller.fill("12,34");
    await transport.fill("0.01");
    await expect(subtotal).toHaveText("12,35 €");
    await seller.fill("-1");
    await expect(subtotal).toHaveText("À corriger");
    await expect(seller).toHaveAttribute("aria-invalid", "true");
    const errorId = (await seller.getAttribute("aria-describedby")).split(" ").at(-1);
    await expect(page.locator(`[id="${errorId}"]`)).toBeVisible();
    await budget.scrollIntoViewIfNeeded();
    await inspect(page, name + "-decision-error");
    await budget.screenshot({ path: new URL(name + "-decision-editor.png", directory).pathname });
    await seller.fill("0");
    await expect(subtotal).toHaveText("0,01 €");
    await context.setOffline(true);
    await transport.fill("123,45");
    await expect(subtotal).toHaveText("123,45 €");
    await expect(budget).toContainText("fonctionne hors connexion");
    await context.setOffline(false);
    await budget.getByRole("button", { name: "Effacer mes estimations" }).click();
    await expect(seller).toHaveValue("");
    await expect(subtotal).toHaveText("Aucune estimation");
    assert.deepEqual(await page.evaluate(() => [JSON.stringify(globalThis.sessionStorage), JSON.stringify(globalThis.localStorage)]), storageBefore);
    assert.deepEqual(writes, []);
    page.off("request", onRequest);
    for (const field of await budget.getByRole("textbox").all()) await field.fill("0");
    await expect(subtotal).toHaveText("0 €");
    await expect(budget).toContainText("0 inconnu");
    await expect(budget).toContainText("n’est pas un coût rendu complet");
    await inspect(page, name + "-decision-filled");
    // Measure real React input-to-paint feedback, with 4x CPU on Chromium.
    const cdp = browser.browserType().name() === "chromium" ? await context.newCDPSession(page) : null;
    if (cdp) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const latency = await seller.evaluate(input => new Promise(resolve => {
      const start = globalThis.performance.now();
      Object.getOwnPropertyDescriptor(globalThis.HTMLInputElement.prototype, "value").set.call(input, "1,23");
      input.dispatchEvent(new globalThis.Event("input", { bubbles: true }));
      globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(() => resolve(globalThis.performance.now() - start)));
    }));
    await expect(subtotal).toHaveText("1,23 €");
    assert.ok(latency <= 100, `Input feedback ${latency}ms`);
    console.log(name, "input-to-paint ms", latency);
    if (cdp) { await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); await cdp.detach(); }
    // Same-session restore clears estimates and waits for existing revalidation.
    await seller.fill("654.32");
    await visibility(true);
    await expect(budget).toBeHidden();
    await visibility(false);
    await expect(budget).toBeVisible();
    await expect(seller).toHaveValue("");
    // Two visible windows can exchange focus without a visibilitychange event.
    await seller.fill("654.32");
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    await expect(seller).toHaveValue("");
    await expect(seller).toBeDisabled();
    await expect(subtotal).toHaveText("Aucune estimation");
    // Visibility alone must not undo a preceding window blur.
    await page.evaluate(() => {
      for (const hidden of [true, false]) {
        Object.defineProperty(globalThis.document, "hidden", { configurable: true, value: hidden });
        globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
      }
    });
    await page.waitForTimeout(150);
    await expect(seller).toBeDisabled();
    let resumeFocus;
    const focusGate = new Promise(resolve => { resumeFocus = resolve; });
    await page.route("**/catalogue/favoris/lecture", async route => { await focusGate; await route.continue(); });
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect(seller).toBeDisabled();
    resumeFocus();
    await expect(seller).toBeEnabled();
    await page.unroute("**/catalogue/favoris/lecture");
    await seller.fill("654.32");
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    await expect(seller).toHaveValue("");
    setScope("b".repeat(64));
    await Promise.all([
      page.waitForEvent("load"),
      page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus"))),
    ]);
    await expect(budget).toBeVisible();
    await open();
    await expect(seller).toHaveValue("");
    await expect(seller).toBeEnabled();
    setScope(firstScope);
    await page.goto(base + path);
    await open();
    // Delayed confirmation cannot expose the previous session's budget.
    await seller.fill("654.32");
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route("**/catalogue/favoris/lecture", async route => { await gate; await route.continue(); });
    await visibility(true);
    setScope("b".repeat(64));
    await visibility(false);
    await expect(budget).toBeHidden();
    release();
    await expect(budget).toBeVisible();
    await page.unroute("**/catalogue/favoris/lecture");
    await open();
    await expect(seller).toHaveValue("");
    setScope(firstScope);
    await page.goto(base + path);
    await open();
    await seller.fill("11");
    await page.getByRole("link", { name: "Annonce suivante", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Renault Clio");
    await page.locator(".decision-features summary").click();
    await expect(page.locator(".decision-features")).toContainText("Aucune caractéristique supplémentaire renseignée.");
    await expect(budget).toContainText("7 inconnus");
    await expect(page.locator(".catalogue-facts").first()).toContainText("Exportée le");
    await open();
    await expect(seller).toHaveValue("");
    await page.getByRole("link", { name: "Annonce précédente", exact: true }).click();
    await open();
    await expect(seller).toHaveValue("");
    // Price replacement and exact maximum admitted by the reader.
    for (const [price, formatted] of [[0, "0 €"], [Number.MAX_SAFE_INTEGER, "90 071 992 547 409,91 €"]]) {
      await seller.fill("77"); setPrice(price); await page.reload(); await open();
      await expect(seller).toHaveValue("");
      await expect(page.locator(".catalogue-detail-price")).toHaveText(formatted);
    }
    await page.setViewportSize({ width: 320, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await seller.fill("12,34");
    await budget.scrollIntoViewIfNeeded();
    await inspect(page, name + "-decision-320-200");
    await budget.screenshot({ path: new URL(name + "-decision-320-200-full.png", directory).pathname });
    await page.setViewportSize(viewport);
    setPrice(1950000);
    // Existing favorite and gallery controls remain operational.
    await page.goto(base + "/catalogue/300");
    const nextPhoto = page.getByRole("button", { name: "Suivante", exact: true });
    await nextPhoto.click();
    await expect(page.locator(".catalogue-gallery")).toContainText("Photo 2 sur 2");
    const favorite = page.getByRole("button", { name: "Favori · Citroën C3" });
    await favorite.click(); await expect(favorite).toHaveAttribute("aria-pressed", "true");
    await favorite.click(); await expect(favorite).toHaveAttribute("aria-pressed", "false");
    for (const state of ["revoked", "partial"]) {
      setState(state); await page.goto(base + "/catalogue/100");
      await expect(budget).toHaveCount(0);
    }
    setState("healthy");
    setScope(null);
    await page.goto(base + "/catalogue/100");
    await estimates.locator("summary").click();
    await expect(seller).toBeDisabled();
    await expect(seller).toHaveValue("");
    setScope(firstScope);
    const plain = await browser.newPage({ viewport, javaScriptEnabled: false });
    await plain.route("https://**/*", route => route.abort());
    try {
      await plain.goto(base + "/catalogue/200");
      await expect(plain.getByRole("heading", { name: "Préparer mon budget" })).toBeVisible();
      await plain.locator(".decision-estimates summary").click();
      await expect(plain.getByRole("textbox").first()).toBeDisabled();
      await expect(plain.locator(".decision-budget")).toContainText("7 inconnus");
      await expect(plain.getByRole("link", { name: "Voir l’annonce sur Leboncoin" })).toBeVisible();
    } finally { await plain.close(); }
  } finally {
    setState("healthy"); setScope(firstScope); setPrice(1950000);
    await context.setOffline(false);
  }
}
