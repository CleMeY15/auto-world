import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { DemoSearchResponseV2 } from "@auto-world/demo-search-contract";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fulfillJson, v2Envelope, v2Error } from "./demo-v2-fixtures";

test("une favorite franchit le seuil après activation, une seule preuve au replay", async ({ page }, info) => {
  const { baseline, delta, catalog } = JSON.parse(execFileSync(process.execPath, [
    "--conditions=auto-world-demo", resolve("../../services/api/test/price-watch-fixture.mjs"),
  ], { encoding: "utf8" })) as { baseline: DemoSearchResponseV2; delta: DemoSearchResponseV2; catalog: unknown };
  const listing = delta.results[0]!;
  expect(baseline.results[0]).toMatchObject({ listingId: listing.listingId, price: { value: { amountMinor: 1660000, currency: "EUR" } } });
  const observed = listing.evidence.find((item) => item.field === "price" && item.value.amountMinor === 1640000)!;
  let delivery: "baseline" | "delta" | "error" = "baseline";
  let reads = 0;
  await page.route("**/api/demo/v2/catalog", (route) => fulfillJson(route, v2Envelope(catalog)));
  await page.route(`**/api/demo/v2/listings/${listing.listingId}`, (route) => {
    reads += 1;
    return delivery === "error" ? fulfillJson(route, v2Error("read_unavailable"), 503)
      : fulfillJson(route, v2Envelope(delivery === "baseline" ? baseline : delta));
  });
  await page.goto(`/demo#detail/${listing.listingId}`);
  await expect(page.getByRole("heading", { name: "Historique des observations" })).toBeVisible();
  await page.getByRole("button", { name: "Ajouter aux favoris" }).click();
  const saved = page.getByRole("button", { name: "Enregistrés", exact: true });
  await saved.click();
  const card = page.locator(".demo-saved-card");
  const input = card.getByLabel("Mon seuil en EUR");
  await card.getByText("Suivre le prix", { exact: true }).press("Enter");
  await input.fill("abc");
  await input.press("Enter");
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await input.fill("16500");
  await input.press("Enter");
  await expect(card.getByText("Gérer la veille", { exact: true })).toBeFocused();
  await expect(card.getByText(/Aucun passage sous le seuil/)).toBeVisible();
  expect(reads).toBe(2);
  const storage = () => page.evaluate(() => ({ ...localStorage, ...sessionStorage }));
  const stored = await storage();
  expect(stored["auto-world.demo.favorites.v1"]).toBe(JSON.stringify({ schemaVersion: 1, listingIds: [listing.listingId] }));
  expect(JSON.stringify(stored)).not.toMatch(/16500|16600/);

  async function reread() {
    await page.getByRole("button", { name: "Retour à la recherche" }).click();
    await saved.click();
  }
  delivery = "delta";
  await reread();
  const notice = card.getByText(/^Passage sous le seuil/);
  await expect(notice).toHaveCount(1);
  await expect(notice).toHaveText(/16\s600,00\sEUR à 16\s400,00\sEUR/u);
  await expect(notice.locator("time")).toHaveAttribute("datetime", observed.observedAt);
  const receipt = await notice.innerText();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await expect(card).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await card.getByText("Gérer la veille").click();
    const audit = await new AxeBuilder({ page }).include(".demo-saved-card").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(audit.violations).toEqual([]);
    await card.screenshot({ path: info.outputPath(`editor-${width}.png`) });
    await card.getByText("Gérer la veille").click();
    await card.screenshot({ path: info.outputPath(`watch-${width}.png`) });
  }
  await reread();
  await expect(notice).toHaveText(receipt, { useInnerText: true });
  expect(reads).toBe(4);
  delivery = "error";
  await reread();
  await expect(card.getByText(/Détail indisponible/)).toBeVisible();
  await expect(notice).toHaveCount(0);
  delivery = "delta";
  const readsBeforeRetry = reads;
  await card.getByRole("button", { name: "Réessayer la lecture du favori 1" }).press("Enter");
  const openDetail = card.getByRole("button", { name: "Voir le détail" });
  await expect(openDetail).toBeFocused();
  await expect(notice).toHaveText(receipt, { useInnerText: true });
  expect(reads).toBe(readsBeforeRetry + 1);
  await openDetail.press("Enter");
  await expect(page.getByRole("heading", { name: "Historique des observations" })).toBeVisible();
  await page.getByRole("button", { name: "Retour à mes listes" }).press("Enter");
  await expect(openDetail).toBeFocused();
  await expect(notice).toHaveText(receipt, { useInnerText: true });
  await expect(notice.locator("time")).toHaveAttribute("datetime", observed.observedAt);
  await card.getByText("Gérer la veille").click();
  await expect(input).toHaveValue("16500,00");
  await input.fill("16700");
  await input.press("Enter");
  await expect(card.getByText(/Prix déjà sous le seuil/)).toBeVisible();
  await expect(notice).toHaveCount(0);
  await card.getByText("Gérer la veille").click();
  await card.getByRole("button", { name: "Arrêter la veille" }).click();
  await expect(card.getByText("Suivre le prix")).toBeFocused();
  expect(await storage()).toEqual(stored);

  await card.getByText("Suivre le prix").click();
  await input.fill("16500");
  await input.press("Enter");
  await card.getByRole("button", { name: "Retirer", exact: true }).click();
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(card.getByText("Suivre le prix")).toBeVisible();
  await expect(card.getByText("Gérer la veille")).toHaveCount(0);
  await card.getByText("Suivre le prix").click();
  await input.fill("16500");
  await input.press("Enter");
  await page.reload();
  await expect(card.getByText("Suivre le prix")).toBeVisible();
  await expect(notice).toHaveCount(0);
  expect(await storage()).toEqual(stored);

  await card.getByText("Suivre le prix").press("Enter");
  await input.fill("16500");
  await input.press("Enter");
  delivery = "error";
  await reread();
  await expect(card.getByText(/Détail indisponible/)).toBeVisible();
  await card.getByText("Gérer la veille").press("Enter");
  await card.getByRole("button", { name: "Arrêter la veille" }).press("Enter");
  await expect(card.getByRole("button", { name: "Retirer", exact: true })).toBeFocused();
  await expect(card.getByText("Gérer la veille")).toHaveCount(0);
});
