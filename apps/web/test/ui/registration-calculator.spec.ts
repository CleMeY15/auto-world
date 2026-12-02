import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const asOf = new Date("2026-12-02T12:00:00+01:00");
const total = /^358,76\s*€$/u;

async function fillOrdinary(page: Page) {
  await page.getByLabel("Votre situation").selectOption("ordinary");
  await page.getByLabel("Titre et démarche").selectOption("definitive");
  await page.getByLabel("Région de votre domicile habituel").selectOption("IDF");
  await page.getByLabel("Puissance fiscale (P.6)").fill("5");
  await page.getByLabel("Énergie (P.3)").selectOption("essence");
  await page.getByLabel("Première immatriculation (B)").fill("2021-12-02");
  await page.getByLabel("Type de date").selectOption("planned");
  await page.getByLabel("Date de délivrance du titre taxable").fill("2026-12-02");
}

function result(page: Page) {
  return page.getByRole("region", { name: "Coût du certificat" });
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(asOf);
});

test("états vide, incomplet et hors périmètre, puis CPI sans région de demande", async ({ page }) => {
  await page.goto("/carte-grise");
  await expect(result(page)).toContainText("Renseignez le formulaire");
  await page.getByLabel("Votre situation").selectOption("ordinary");
  await expect(result(page)).toContainText("Complétez les informations");
  await page.getByRole("button", { name: "Estimer le coût" }).click();
  await expect(result(page).getByText("Non calculé", { exact: true })).toHaveCount(3);
  await expect(result(page).getByText("Total estimé", { exact: true })).toHaveCount(0);

  await page.getByLabel("Votre situation").selectOption("excluded");
  await expect(result(page)).toContainText("Démarche hors périmètre");
  await expect(result(page).getByText("Hors périmètre", { exact: true })).toHaveCount(3);
  await expect(page.getByRole("link", { name: "Continuer sur Service Public" })).toBeVisible();

  await fillOrdinary(page);
  await expect(result(page).getByText("Total estimé", { exact: true })).toBeVisible();
  await page.getByLabel("Titre et démarche").selectOption("identical-after-cpi");
  await expect(page.getByLabel("Région où la demande du CPI est adressée")).toHaveValue("");
  await expect(page.getByLabel("Date de délivrance du CPI taxable")).toHaveValue("");
  await page.getByLabel("Date de délivrance du CPI taxable").fill("2026-03-31");
  await expect(result(page).locator("summary").filter({ hasText: "Y1" })).toContainText("Non calculé");
  await expect(result(page).locator("summary").filter({ hasText: "Y4" })).toContainText(/11,00\s*€/u);
  await expect(result(page).locator("summary").filter({ hasText: "Y5" })).toContainText(/2,76\s*€/u);
  await expect(result(page).getByText("Total estimé", { exact: true })).toHaveCount(0);
  await page.getByLabel("Région où la demande du CPI est adressée").selectOption("HDF");
  await expect(result(page)).toContainText(/223,76\s*€/u);
});

test("calcul hors ligne, aucune requête, clavier, copie et partage privé rejouable", async ({ context, page, baseURL }, testInfo) => {
  const requests: string[] = [];
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
      writeText: async () => { throw new Error("Presse-papiers indisponible"); },
    } });
  });
  await page.goto("/carte-grise", { waitUntil: "networkidle" });
  page.on("request", (request) => requests.push(request.url()));
  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: "Hors ligne" })).toBeVisible();
  await fillOrdinary(page);
  const started = Date.now();
  await page.getByRole("button", { name: "Estimer le coût" }).press("Enter");
  await expect(result(page).getByText("Total estimé", { exact: true })).toBeVisible({ timeout: 1_000 });
  await expect(result(page).getByText(total)).toBeVisible();
  const elapsed = Date.now() - started;
  expect(elapsed).toBeLessThan(1_000);
  testInfo.annotations.push({ type: "calcul et affichage Playwright (ms)", description: String(elapsed) });

  const row = result(page).locator("summary").filter({ hasText: "Y1" });
  await row.press("Enter");
  await expect(row.locator("..")).toHaveJSProperty("open", true);
  await expect(result(page).getByText("Effet au 01/03/2026", { exact: false })).toBeVisible();
  const source = result(page).getByRole("link", { name: /Loi n° 2026-103, art. 60/ });
  await expect(source).toHaveAttribute("referrerpolicy", "no-referrer");
  await row.press("Space");
  await expect(row.locator("..")).toHaveJSProperty("open", false);

  await page.getByRole("button", { name: "Copier le résultat" }).click();
  const copy = page.getByRole("textbox", { name: "Texte à copier" });
  await expect(copy).toHaveValue(/Total estimé — 358,76\s*€/u);
  await page.getByRole("button", { name: "Copier le lien" }).click();
  await expect(copy).toHaveValue(/jeu=fr-occasion-vp-/u);
  const share = new URL(await copy.inputValue());
  expect(share.origin).toBe(baseURL);
  expect(share.search).toBe("");
  const params = new URLSearchParams(share.hash.slice("#carte-grise?".length));
  expect(Object.fromEntries(params)).toEqual({
    jeu: "fr-occasion-vp-2026-12-02.2", scope: "ordinary", title: "definitive", region: "IDF",
    power: "5", energy: "essence", first: "2021-12-02", timing: "planned", issue: "2026-12-02",
  });
  expect(requests).toEqual([]);

  await context.setOffline(false);
  await page.goto(share.href);
  await expect(result(page).getByText(total)).toBeVisible();
  params.set("jeu", "fr-occasion-vp-2026-12-02.1");
  share.hash = `carte-grise?${params}`;
  await page.goto(share.href);
  await expect(result(page).getByText(total)).toBeVisible();
  params.set("jeu", "indisponible");
  share.hash = `carte-grise?${params}`;
  await page.goto(share.href);
  await expect(page.getByText("Le barème de ce lien est indisponible.", { exact: false })).toBeVisible();
  await expect(result(page).getByText("Total estimé", { exact: true })).toHaveCount(0);
});

test("péremption et date hors fenêtre empêchent un total prévisionnel", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-12-03T00:01:00+01:00"));
  await page.goto("/carte-grise");
  await fillOrdinary(page);
  await page.getByLabel("Date de délivrance du titre taxable").fill("2027-12-03");
  await page.getByRole("button", { name: "Estimer le coût" }).click();
  await expect(result(page).getByRole("status").filter({ hasText: "plus de 12 mois" })).toBeVisible();
  await expect(result(page).getByText("Total estimé", { exact: true })).toHaveCount(0);
});

test("matrice clair et sombre, contraste WCAG et texte à 200 %", async ({ page, browserName }, testInfo) => {
  test.setTimeout(120_000);
  for (const [width, height] of [[390, 844], [1280, 900]] as const) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto("/carte-grise");
      await fillOrdinary(page);
      await page.getByRole("button", { name: "Estimer le coût" }).click();
      await expect(result(page).getByText(total)).toBeVisible();
      await result(page).locator("summary").filter({ hasText: "Y1" }).click();
      await expect(page.locator("body")).toHaveCSS("color-scheme", colorScheme);
      const issues = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(issues.violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      const directory = process.env.AW_REGISTRATION_CAPTURES;
      if (directory) await mkdir(directory, { recursive: true });
      const name = `carte-grise-${browserName}-${width}-${colorScheme}.png`;
      await page.screenshot({ fullPage: true, path: directory ? path.join(directory, name) : testInfo.outputPath(name) });
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await expect(result(page).getByText(total)).toBeVisible();
      await expect(page.getByRole("link", { name: "Continuer sur Service Public" })).toBeVisible();
    }
  }
});

test("la confirmation P.6 est explicite et doit être renouvelée après une modification", async ({ page }) => {
  await page.goto("/carte-grise");
  await fillOrdinary(page);
  await page.getByLabel("Région de votre domicile habituel").selectOption("NOR");
  const power = page.getByLabel("Puissance fiscale (P.6)");
  await power.fill("1000000");
  await page.getByRole("button", { name: "Estimer le coût" }).click();
  await expect(power).toHaveAccessibleDescription(/Au-delà de 99 CV/u);
  await expect(result(page).locator("summary").filter({ hasText: "Y1" })).toContainText("Non calculé");
  await expect(result(page).locator("summary").filter({ hasText: "Y4" })).toContainText(/11,00\s*€/u);
  await expect(result(page).getByText("Total estimé", { exact: true })).toHaveCount(0);

  const confirmation = page.getByRole("checkbox", { name: "Je confirme la puissance indiquée en P.6." });
  await confirmation.check();
  await expect(result(page).getByText(/^60\s000\s013,76\s*€$/u)).toBeVisible();
  await power.fill("101");
  await expect(confirmation).not.toBeChecked();
  await expect(result(page).getByText("Total estimé", { exact: true })).toHaveCount(0);
});

test("les paramètres divergents d’un lien bloquent uniquement les postes concernés", async ({ page }) => {
  const options = {
    jeu: "fr-occasion-vp-2026-12-02.2", scope: "ordinary", title: "definitive", region: "IDF",
    power: "5", energy: "essence", first: "2021-12-02", timing: "planned", issue: "2026-12-02", shipping: "2026-12-02",
  };
  const row = (code: string) => result(page).locator("summary").filter({ hasText: code });
  const params = new URLSearchParams(options);
  params.append("power", "5");
  await page.goto(`/carte-grise#carte-grise?${params}`);
  await expect(result(page).getByText(total)).toBeVisible();
  for (const [key, other, affected] of [
    ["power", "6", "Y1"], ["region", "NOR", "Y1"], ["issue", "2026-02-12", "Y4"], ["shipping", "2026-12-03", "Y5"],
  ]) {
    const ambiguous = new URLSearchParams(options);
    ambiguous.append(key!, other!);
    await page.goto(`/carte-grise#carte-grise?${ambiguous}`);
    await expect(page.getByText("Le lien contient des valeurs contradictoires.", { exact: false })).toBeVisible();
    await expect(row(affected!)).toContainText("Non calculé");
    await expect(row(affected === "Y5" ? "Y4" : "Y5")).toContainText(/(?:11,00|2,76)\s*€/u);
    await expect(result(page).getByText("Total estimé", { exact: true })).toHaveCount(0);
  }
  params.append("power", "6");
  await page.goto(`/carte-grise#carte-grise?${params}`);
  await page.getByLabel("Puissance fiscale (P.6)").fill("5");
  await expect(result(page).getByText(total)).toBeVisible();
});

test.describe("saisie en français", () => {
  test.use({ locale: "fr-FR", viewport: { width: 390, height: 844 } });

  test("les confirmations distinguent le 2 décembre du 12 février en Île-de-France", async ({ page, browserName }, testInfo) => {
    await page.goto("/carte-grise");
    await fillOrdinary(page);
    const issue = page.getByLabel("Date de délivrance du titre taxable");
    await expect(issue).toHaveAccessibleDescription(/2 décembre 2026/u);
    await expect(page.getByLabel("Première immatriculation (B)")).toHaveAccessibleDescription("2 décembre 2021");
    await page.getByText("Préciser la date d’envoi").click();
    const shipment = page.getByLabel("Envoi du titre définitif (facultatif)");
    await shipment.fill("2026-12-03");
    await expect(shipment).toHaveAccessibleDescription("3 décembre 2026");
    await page.getByRole("button", { name: "Estimer le coût" }).click();
    await expect(result(page).getByText(total)).toBeVisible();

    if (browserName === "chromium") {
      const directory = process.env.AW_REGISTRATION_CAPTURES;
      if (directory) await mkdir(directory, { recursive: true });
      const name = "carte-grise-chromium-390-fr-FR.png";
      await page.screenshot({ fullPage: true, path: directory ? path.join(directory, name) : testInfo.outputPath(name) });
    }

    await issue.fill("2026-02-12");
    await expect(issue).toHaveAccessibleDescription(/12 février 2026/u);
    await expect(result(page).getByText(/^288,76\s*€$/u)).toBeVisible();
  });
});

test("résoudre un titre ambigu exige la région de la demande du CPI ou du domicile", async ({ page }) => {
  const params = new URLSearchParams({
    jeu: "fr-occasion-vp-2026-12-02.2", scope: "ordinary", title: "definitive", region: "NOR",
    power: "5", energy: "essence", first: "2021-12-02", timing: "planned", issue: "2026-12-02",
  });
  params.append("title", "taxable-cpi");
  const row = (code: string) => result(page).locator("summary").filter({ hasText: code });
  for (const [title, regionLabel, issueLabel] of [
    ["taxable-cpi", "Région où la demande du CPI est adressée", "Date de délivrance du CPI taxable"],
    ["definitive", "Région de votre domicile habituel", "Date de délivrance du titre taxable"],
  ] as const) {
    await page.goto(`/carte-grise#carte-grise?${params}`);
    await page.reload();
    await expect(row("Y1")).toContainText("Non calculé");
    await expect(row("Y4")).toContainText("Non calculé");
    await page.getByLabel("Titre et démarche").selectOption(title);
    await page.getByLabel(issueLabel).fill("2026-12-02");
    const region = page.getByLabel(regionLabel);
    await expect(region).toHaveValue("");
    await expect(row("Y1")).toContainText("Non calculé");
    await expect(row("Y4")).toContainText(/11,00\s*€/u);
    await region.selectOption("HDF");
    await expect(result(page).getByText(/^228,76\s*€$/u)).toBeVisible();
  }
});

test("deux dates de délivrance en conflit ne masquent pas un envoi antérieur", async ({ page }) => {
  const params = new URLSearchParams({
    jeu: "fr-occasion-vp-2026-12-02.2", scope: "ordinary", title: "definitive", region: "NOR",
    power: "5", energy: "essence", first: "2021-12-02", timing: "planned", shipping: "2026-12-02",
  });
  const row = result(page).locator("summary").filter({ hasText: "Y5" });
  for (const dates of [["2026-12-03"], ["2026-12-04"], ["2026-12-03", "2026-12-04"]]) {
    params.delete("issue");
    for (const date of dates) params.append("issue", date);
    await page.goto(`/carte-grise#carte-grise?${params}`);
    await expect(row).toContainText("Non calculé");
    await expect(result(page).getByText("Total estimé", { exact: true })).toHaveCount(0);
  }
  const shipment = page.getByLabel("Envoi du titre définitif (facultatif)");
  await shipment.fill("2026-12-04");
  await expect(row).toContainText(/2,76\s*€/u);
  await expect(result(page).getByText("Total estimé", { exact: true })).toHaveCount(0);
});

test("le rejeu .1 signale seulement la preuve révisée et affiche les sources d’origine", async ({ page }) => {
  const params = new URLSearchParams({
    jeu: "fr-occasion-vp-2026-12-02.1", scope: "ordinary", title: "definitive", region: "HDF",
    power: "5", energy: "fuel-hybrid", first: "2021-01-01", timing: "actual", issue: "2025-03-01",
  });
  const row = result(page).locator("summary").filter({ hasText: "Y1" });
  await page.goto(`/carte-grise#carte-grise?${params}`);
  await expect(result(page).getByText(/^223,76\s*€$/u)).toBeVisible();
  await expect(row.getByText("Preuve révisée depuis ce barème.", { exact: false })).toBeVisible();
  await expect(result(page).getByText("Preuve révisée depuis ce barème.", { exact: false })).toHaveCount(1);
  await row.click();
  const hybridSources = result(page).locator("li").filter({ hasText: "Loi n° 2025-127 art. 119, 2°" });
  await expect(hybridSources.getByRole("link", { name: /BOI-AIS-MOB-10-20-30, § 160 et 190/u })).toBeVisible();
  await expect(result(page).getByRole("link", { name: /BOI-AIS-MOB-10-20-30, § 200/u })).toHaveCount(0);
  params.set("jeu", "fr-occasion-vp-2026-12-02.2");
  await page.goto(`/carte-grise#carte-grise?${params}`);
  await page.reload();
  await expect(row.getByText("Preuve révisée depuis ce barème.", { exact: false })).toHaveCount(0);
  await expect(result(page).getByText(/^223,76\s*€$/u)).toBeVisible();
  await row.click();
  await expect(hybridSources.getByRole("link", { name: /BOI-AIS-MOB-10-20-30, § 200/u })).toBeVisible();
});
