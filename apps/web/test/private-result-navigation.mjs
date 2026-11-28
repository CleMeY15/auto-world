import assert from "node:assert/strict";
import { expect } from "@playwright/test";

export async function checkResultNavigation({ page, base, mode, reads, inspect }) {
  const link = name => page.getByRole("link", { name, exact: true });
  const firstPage = base + "/catalogue?yearMin=2022&limit=2&q=%32%30%32%32&sort=price-asc#catalogue-results";
  const back = link("Retour aux annonces");
  const nav = page.getByRole("navigation", { name: "Annonces de cette page" });
  const next = link("Annonce suivante");
  const previous = link("Annonce précédente");

  await page.goto(firstPage);
  // Wait for the browser to preserve the exact encoding of this pasted search.
  const first = page.getByRole("link", { name: /Citroën C3/ });
  await expect(first).toHaveAttribute("href", /q=%32%30%32%32/);
  const before = reads.length;
  await first.press("Enter");
  await expect(nav).toContainText("Annonce 1 sur 2");
  await expect(previous).toHaveCount(0);
  await next.focus();
  await inspect();
  await next.press("Enter");
  await expect(nav).toContainText("Annonce 2 sur 2");
  await expect(next).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Peugeot 208" })).toBeVisible();
  await previous.click();
  await expect(nav).toContainText("Annonce 1 sur 2");
  mode("partial");
  await next.click();
  await expect(page.getByRole("heading", { name: "Annonce indisponible" })).toBeVisible();
  mode("healthy");
  await link("Réessayer").click();
  await expect(page.getByRole("heading", { name: "Peugeot 208" })).toBeVisible();
  assert.deepEqual(reads.slice(before), ["300", "100", "300", "100", "100"]);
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
  for (const url of ["/catalogue/100?limit=1", "/catalogue/100?limit=1&parcours=100,300"]) {
    await page.goto(base + url);
    await expect(nav).toHaveCount(0);
    await expect(back).toHaveAttribute("href", "/catalogue?limit=1");
  }
}
