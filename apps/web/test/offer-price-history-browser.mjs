import assert from "node:assert/strict";
import { expect } from "@playwright/test";

// Fresh context, authenticated fixture 100 with reader capability. setHistory
// replaces the synthetic internal-reader reply, including 404/503 via status.
export async function checkOfferPriceHistory({ page, base, name, inspect, setHistory, firstScope, setScope }) {
  const section = page.locator(".offer-history");
  const summary = section.locator("summary");
  const payload = { id: "100", expiresAt: "2099-01-01T00:00:00.000000Z", primaryPriceVerified: true, truncated: false,
    records: [{ at: "2026-01-02T10:24:00.000000Z", dateKind: "file_export", cents: null },
      { at: "2026-01-01T09:10:00.000000Z", dateKind: "source_capture", cents: 1200001 }] };
  const path = "/catalogue/historique/lecture";
  let calls = 0;
  page.on("request", r => { if (r.url().endsWith(path)) calls++; });
  const open = async () => { await summary.focus(); await page.keyboard.press("Enter"); };
  const cycle = async () => { await summary.click(); await expect(section).not.toHaveAttribute("open", ""); await open(); };
  const context = page.context();
  setHistory(payload);
  try {
    await page.goto(base + "/catalogue/100");
    await expect(page.locator(".decision-ready")).toContainText("Saisie disponible ·");
    assert.equal(calls, 0);
    const origin = await page.evaluate(() => globalThis.performance.timeOrigin);
    const budget = page.getByRole("textbox", { name: "Frais vendeur (EUR)", exact: true });
    await page.locator(".decision-estimates summary").click();
    await budget.fill("1,23");
    await open();
    await expect(section.getByText("Prix inconnu")).toBeVisible();
    await expect(section.locator("li").last()).toContainText("12 000,01 €");
    await expect(section.getByRole("note")).toHaveCount(0);
    await expect(budget).toHaveValue("1,23");
    await section.scrollIntoViewIfNeeded();
    await inspect(page, name + "-history");
    await page.setViewportSize({ width: 320, height: 844 });
    await page.addStyleTag({ content: "html {font-size:200% !important}" });
    await section.locator("ol").scrollIntoViewIfNeeded();
    await inspect(page, name + "-history-320");
    setHistory({ ...payload, records: [] }); await cycle();
    await expect(section).toContainText("Aucun enregistrement disponible");
    setHistory({ ...payload, primaryPriceVerified: false, records: [payload.records[0]] }); await cycle();
    await expect(section).toContainText("1 enregistrement disponible");
    await expect(section.getByRole("note")).toHaveText("Le prix affiché sur cette fiche n'a pas pu être vérifié dans l'historique de la source.");
    await expect(section.getByText("Prix inconnu")).toBeVisible();
    setHistory({ ...payload, records: Array(50).fill(payload.records[1]), truncated: true }); await cycle();
    await expect(section).toContainText("50 enregistrements disponibles les plus récents");
    setHistory(null, 503); await cycle(); await expect(section.getByRole("button")).toBeVisible();
    setHistory(payload); await section.getByRole("button").click(); await expect(section.locator("li")).toHaveCount(2);
    await context.setOffline(true);
    await expect(section).toContainText("Connexion interrompue");
    await section.getByRole("button").click();
    await expect(section.getByText("Connexion interrompue.", { exact: false })).toBeVisible();
    await context.setOffline(false);
    await expect(section.locator("li")).toHaveCount(2);
    const gate = Promise.withResolvers(), entered = Promise.withResolvers();
    const hold = async route => { entered.resolve(); await gate.promise; await route.continue().catch(() => {}); };
    await page.route("**" + path, hold);
    await cycle(); await entered.promise;
    await expect(section).toContainText("Lecture des enregistrements");
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    gate.resolve(); await page.unroute("**" + path, hold);
    await expect(section.locator("ol")).not.toBeVisible();
    setHistory(null, 404);
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect(section).toContainText("Enregistrements indisponibles");
    assert.equal(await page.evaluate(() => globalThis.performance.timeOrigin), origin);
    setHistory(payload); await cycle();
    await expect(section.locator("li")).toHaveCount(2);
    const visibility = hidden => page.evaluate(value => {
      Object.defineProperty(globalThis.document, "hidden", { configurable: true, value });
      globalThis.document.dispatchEvent(new globalThis.Event("visibilitychange"));
    }, hidden);
    const brieflyExposed = await page.evaluate(() => {
      globalThis.dispatchEvent(new globalThis.Event("blur"));
      globalThis.dispatchEvent(new globalThis.Event("focus"));
      return Boolean(globalThis.document.querySelector(".offer-history ol")?.getClientRects().length);
    });
    assert.equal(brieflyExposed, false);
    await visibility(true); await expect(section.locator("ol")).not.toBeVisible();
    setHistory({ ...payload, primaryPriceVerified: false, records: [payload.records[0]] });
    await visibility(false); await expect(section.locator("li")).toHaveCount(1);
    // A visible window stays masked after blur until focus actually returns.
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("blur")));
    const beforeMixed = calls;
    await visibility(true); await visibility(false);
    await page.waitForTimeout(150);
    await expect(section.locator("ol")).not.toBeVisible();
    assert.equal(calls, beforeMixed);
    await page.evaluate(() => globalThis.dispatchEvent(new globalThis.Event("focus")));
    await expect(section.locator("li")).toHaveCount(1);
    // Real timers continue while only the device's civil clock is changed.
    const utc = ms => new Date(ms).toISOString().replace("Z", "000Z");
    for (const offset of [-3600000, 3600000]) {
      await page.evaluate(offset => {
        globalThis.originalHistoryNow ??= globalThis.Date.now;
        globalThis.Date.now = () => globalThis.originalHistoryNow() + offset;
      }, offset);
      setHistory({ ...payload, expiresAt: utc(Date.now() + 1800),
        records: [{ ...payload.records[1], at: utc(Date.now() - 60000) }] });
      const beforeExpiry = calls;
      await cycle();
      await expect(section.locator("li")).toHaveCount(1);
      await expect(section.getByRole("button", {name:"Actualiser"})).toBeVisible();
      await expect.poll(() => calls).toBe(beforeExpiry + 2);
      await expect(section.locator("ol")).toHaveCount(0);
    }
    await page.evaluate(() => { globalThis.Date.now = globalThis.originalHistoryNow; });
    // Final session confirmation may consume the entire remaining lifetime.
    const slowReceiptRelease = Promise.withResolvers();
    const slowReceiptStarted = page.waitForRequest("**/catalogue/favoris/lecture", { timeout: 5000 });
    const slowReceipt = async route => { await slowReceiptRelease.promise; await route.continue(); };
    await page.route("**/catalogue/favoris/lecture", slowReceipt);
    setHistory({ ...payload, expiresAt: utc(Date.now() + 700) });
    await cycle(); await slowReceiptStarted;
    await page.waitForTimeout(900);
    slowReceiptRelease.resolve();
    await expect(section).toContainText("Ces prix ont expiré");
    await expect(section.locator("ol")).toHaveCount(0);
    await page.unroute("**/catalogue/favoris/lecture", slowReceipt);
    // Expiration alone does not silently reload an old snapshot.
    setHistory(payload);
    await page.waitForTimeout(100);
    await expect(section.locator("ol")).toHaveCount(0);
    // Rotate after the data response, before the independent final receipt.
    const receiptStarted = Promise.withResolvers(), receiptRelease = Promise.withResolvers();
    const receipt = async route => { receiptStarted.resolve(); await receiptRelease.promise; await route.continue(); };
    await page.route("**/catalogue/favoris/lecture", receipt);
    setHistory(payload); await cycle(); await receiptStarted.promise;
    await expect(section.locator("ol")).toHaveCount(0);
    const rotated = page.waitForEvent("load");
    setScope("b".repeat(64)); receiptRelease.resolve();
    await rotated;
    await expect(section).not.toHaveAttribute("open", "");
    await page.unroute("**/catalogue/favoris/lecture", receipt);

    await expect(section.locator("ol")).toHaveCount(0);
    const api = context.request;
    for (const [body, status] of [[{ scope: firstScope, id: "100" }, 403], [{scope: "b".repeat(64), id:"01"},400],
      [{scope: "b".repeat(64), id:"100", padding:"x".repeat(512)},413]]) {
      const response = await api.post(base + path, { data: body });
      assert.equal(response.status(), status);
      assert.equal(await response.text(), "");
      assert.match(response.headers()["cache-control"], /no-store/u);
    }
  } finally { setHistory(payload); setScope(firstScope); await context.setOffline(false); }
}
