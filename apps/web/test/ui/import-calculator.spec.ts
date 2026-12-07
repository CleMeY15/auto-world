import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const dec = "2026-12-02";
const common = {
  corridor:"de-fr-private-m1", seller:"private", firstRegistration:"2025-12-02", firstService:"2025-12-02",
  delivery:dec, transfer:dec, title:"permanent", titleTiming:"actual", titleDate:dec, application:dec, shipment:dec,
  quitusRequest:dec, ww:"absent", homeRegion:"ARA", department:"69", deliveryKm:"25000", vatVehicle:"yes",
  euCirculation:"yes", foreignVatToCorrect:"no", vinMatches:"yes", conformity:"provided", exportPlate:"no",
  reception:"eu-complete", cycle:"wltp", co2Gkm:"102", massKg:"1499", energy:"essence", powerCv:"5",
  accessible:"no", disabilityExempt:"no", dependentChildren:"0",
};
async function open(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-07T12:00:00Z"));
  await page.goto("/importation");
  await page.locator(".import-entry > summary").press("Enter");
}
async function fill(page: Page, values: Record<string, string>) {
  for (const summary of await page.locator(".import-entry form details > summary").all()) await summary.click();
  for (const [k,v] of Object.entries(values)) {
    const field = page.locator("#import-" + k);
    if (await field.evaluate(el => el.tagName === "SELECT")) await field.selectOption(v);
    else await field.fill(v);
  }
}
const calc = (page: Page) => page.getByRole("button", { name: "Calculer les frais" }).click();
const result = (page: Page) => page.getByRole("region", { name: "Votre estimation" });
const post = (page: Page, label: string) => result(page).locator("summary").filter({ hasText: label });
const cases: [string, Record<string,string>, string, string, string?][] = [
  ["01", {}, "TVA française", "0,00 €", "228,76 €"],
  ["05", {deliveryKm:"6000"}, "TVA française", "Non calculé", "228,76 €"],
  ["07", {co2Gkm:"113", massKg:"1609"}, "Malus sur la masse", "88,00 €", "360,76 €"],
  ["12", {co2Gkm:"113", massKg:"1609", dependentChildren:"3", seats:"5", familyIntervalEligible:"yes"}, "Remboursement familial", "132,00 €", "360,76 €"],
  ["16", {ww:"issued-taxable",wwDate:"2026-12-01"}, "Taxe fixe du WW", "11,00 €", "239,76 €"],
  ["24", {titleTiming:"planned", titleDate:"2027-01-02", delivery:"2027-01-02", shipment:"2027-01-02", firstRegistration:"2026-01-02",firstService:"2026-01-02", seller:"professional-normal", netEuroCents:"15000",deliveryKm:"6000"}, "TVA française", "3 000,00 €"],
];
for (const [id, overrides, label, amount, subtotal] of cases) test("DEFR-" + id + " via le formulaire", async ({ page }) => {
  await open(page);
  await fill(page, { ...common, ...overrides });
  await expect(page.locator("#import-firstRegistration-help time")).toHaveText(id === "24" ? "2 janvier 2026" : "2 décembre 2025");
  await calc(page);
  await expect(post(page,label)).toContainText(amount);
  if (subtotal) await expect(result(page).getByText("Sous-total des postes connus").locator("..")).toContainText(subtotal);
  await expect(result(page)).not.toContainText("Total des frais à avancer");
  if (id === "16") await expect(post(page,"Envoi du WW")).toContainText("Non calculé");
  if (id === "24") {
    await post(page,label).click();
    await result(page).getByText(/Voir les sources/u).first().click();
    await expect(result(page).getByRole("link", { name: /CIBS L. 242-2 à 4/u }).first()).toBeVisible();
  }
});

test("dossier exact, devis exclu, partage, erreur et calcul hors ligne", async ({ page, context }) => {
  await open(page);
  await calc(page);
  await expect(page.getByRole("status").filter({ hasText:"Renseignez les informations" })).toBeVisible();
  await fill(page, common);
  await page.locator("#import-powerCv").fill("-1");
  await calc(page);
  await expect(page.locator("#import-powerCv")).toBeFocused();
  await page.locator("#import-powerCv").fill("5");
  for (const k of ["plates","transport","ancillary"]) await page.locator("#expense-" + k).selectOption("absent");
  await context.setOffline(true);
  await expect(page.getByText(/Hors ligne · Le calcul/u)).toBeVisible();
  const requests: string[] = [];
  page.on("request", r => requests.push(r.url()));
  await calc(page);
  await expect(result(page)).toContainText("Total des frais à avancer · 228,76 €");
  await page.locator("#expense-transport").selectOption("quote");
  await page.locator("#transport-amount").fill("150,55");
  await page.locator("#transport-date").fill(dec);
  await calc(page);
  await expect(result(page).locator("summary").filter({ hasText: /^Transport/u })).toContainText("Devis estimatif · 150,55 €");
  await expect(result(page)).not.toContainText("Total des frais à avancer");
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {configurable:true, value:{
    writeText: () => Promise.reject(new DOMException("Accès refusé", "NotAllowedError")),
  }}));
  await page.getByRole("button", { name:"Copier le lien" }).click();
  const link = await page.getByLabel("Lien à copier").inputValue();
  expect(link).not.toMatch(/dependentChildren|department|disabilityExempt|pricePaid|transport|homeRegion/u);
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {configurable:true, value:{
    writeText: (text: string) => { document.documentElement.dataset.copied = text; return Promise.resolve(); },
  }}));
  await page.getByRole("button", { name:"Copier le lien" }).click();
  await expect(page.getByRole("status").filter({hasText:"Lien copié."})).toBeVisible();
  expect(await page.locator("html").getAttribute("data-copied")).toBe(link);
  expect(requests).toEqual([]);
  await context.setOffline(false);
  await page.goto(link);
  await expect(page.locator("#import-seller")).toBeVisible();
  await page.getByText("Caractéristiques du véhicule et domicile", {exact:true}).click();
  await expect(page.locator("#import-powerCv")).toHaveValue("5");
  await expect(page.locator("#import-homeRegion")).toHaveValue("");
  await page.locator("#import-corridor").selectOption("excluded");
  await calc(page);
  await expect(result(page)).toContainText("déjà immatriculée en France");
  await expect(result(page)).not.toContainText("Sous-total");
});

test("lecture mobile et bureau, contraste et mesures de chargement", async ({ page, browserName }, info) => {
  if (browserName === "chromium") await page.addInitScript(() => {
    const metrics = { lcp: 0, cls: 0 };
    Object.assign(window, { importMetrics: metrics });
    new PerformanceObserver(list => { for (const entry of list.getEntries()) metrics.lcp = entry.startTime; }).observe({type:"largest-contentful-paint", buffered:true});
    new PerformanceObserver(list => { for (const e of list.getEntries()) {
      const entry = e as PerformanceEntry & { hadRecentInput: boolean; value:number };
      if (!entry.hadRecentInput) metrics.cls += entry.value;
    } }).observe({type:"layout-shift", buffered:true});
  });
  await page.goto("/importation", { waitUntil:"networkidle" });
  if (browserName === "chromium") {
    const metrics = await page.evaluate(() => (window as typeof window & {importMetrics:{lcp:number;cls:number}}).importMetrics);
    console.log("importation", metrics);
    expect(metrics.lcp).toBeGreaterThan(0);
    expect(metrics.lcp).toBeLessThan(2500);
    expect(metrics.cls).toBeLessThanOrEqual(0.1);
  }
  await page.locator(".import-entry > summary").click();
  await fill(page, common);
  for (const summary of await page.locator(".import-entry form details > summary").all()) await summary.click();
  await calc(page);
  await post(page, "TVA française").click();
  const dir = process.env.AW_IMPORT_SCREENSHOTS ?? info.outputDir;
  await mkdir(dir, {recursive:true});
  for (const colorScheme of ["light","dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [390,1280]) {
      await page.setViewportSize({ width, height:width === 390 ? 844 : 900 });
      for (const [kind, selector] of [["formulaire",".import-entry"],["resultat","#import-result-title"]] as const) {
        await page.locator(selector).evaluate(el => el.scrollIntoView({block:"start",behavior:"instant"}));
        await page.screenshot({path:path.join(dir, browserName + "-" + width + "-" + colorScheme + "-" + kind + ".png")});
      }
    }
    const audit = await new AxeBuilder({page}).include(".import-estimator").withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze();
    expect(audit.violations.flatMap(v => v.nodes.map(n => [v.id, n.target, n.failureSummary]))).toEqual([]);
  }
  await page.setViewportSize({width:320,height:844});
  await page.addStyleTag({ content:"html {font-size:200%}" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

const sharePath = "/importation#importation?jeu=de-fr-vp%2FADR-0048%402026-12-07.1&energy=essence&powerCv=5";

test("revue 1 · bordure et message après la sortie du champ", async ({ page }) => {
  await open(page);
  await page.getByText("Caractéristiques du véhicule et domicile", {exact:true}).click();
  const power = page.locator("#import-powerCv");
  const color = () => power.evaluate(el => getComputedStyle(el).borderTopColor);
  const normal = await color();
  await power.fill("0");
  const whileTyping = await power.getAttribute("aria-invalid");
  await power.press("Tab");
  await expect(power).toHaveAttribute("aria-invalid", "true");
  expect(await color()).not.toBe(normal);
  expect(whileTyping).toBe("false");
  await expect(page.locator("#import-powerCv-help")).toContainText("entier positif");
});

for (const accepted of [true,false]) test("revue 1 · arrivée par lien " + (accepted ? "accepté" : "refusé"), async ({ page }) => {
  await page.goto(accepted ? sharePath : "/importation#importation?jeu=old");
  await expect(page.getByRole("status").filter({hasText: accepted ? "Caractéristiques partagées chargées" : "incompatibles"})).toBeVisible();
  await expect(page.locator(".import-arrival")).toBeInViewport();
  const km = page.locator("#import-deliveryKm");
  await km.fill("7200");
  await page.evaluate(() => { location.hash = "demarches"; });
  await expect(km).toHaveValue("7200");
});

test("revue 1 · sortie unique vers le simulateur pour une réimportation", async ({ page }) => {
  await open(page);
  await page.locator("#import-corridor").selectOption("excluded");
  await calc(page);
  await expect(result(page).locator("details")).toHaveCount(0);
  await expect(result(page).getByRole("link").first()).toHaveText("Vérifier sur le simulateur officiel");
  await expect(result(page)).toContainText("déjà immatriculée en France");
});

test("revue 1 · hiérarchie imprimée", async ({ page }) => {
  await open(page);
  await page.locator("#import-corridor").selectOption("de-fr-private-m1");
  await calc(page);
  await page.emulateMedia({media:"print"});
  const size = (selector: string) => page.locator(selector).evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  expect(await size("h1")).toBeGreaterThan(await size("#import-result-title"));
  const revision = result(page).getByText(/Évaluation du/u);
  await expect(revision).toBeVisible();
  expect(await revision.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeLessThan(await size(".import-page"));
});

test("revue 1 · explications du calcul en français", async ({ page }) => {
  await open(page);
  await fill(page, {...common, titleTiming:"planned", titleDate:"2027-01-02", shipment:"2027-01-02",
    deliveryKm:"4000", netEuroCents:"15000", exportPlate:"yes", exportDecisionDate:"2026-12-10"});
  await calc(page);
  await post(page, "TVA française").click();
  await expect(result(page)).toContainText("15 000,00 € HT × 20 %");
  await post(page, "Attribution des plaques export").click();
  await expect(result(page)).toContainText("10 décembre 2026");
  await expect(result(page)).not.toContainText(/centimes|exportPlate|nº [0-9]|\(D3\)/u);
});

test("revue 1 · états visuels du dossier et résultat intégral", async ({ page, context, browserName }, info) => {
  test.setTimeout(120000);
  const dir = path.join(process.env.AW_IMPORT_SCREENSHOTS ?? info.outputDir, "revue-1");
  await mkdir(dir, {recursive:true});
  async function capture(state: string, anchor: string, whole = false) {
    for (const width of [390,1280]) {
      await page.setViewportSize({width,height:width === 390 ? 844 : 900});
      for (const colorScheme of ["light","dark"] as const) {
        await page.emulateMedia({colorScheme});
        const area = page.locator(anchor);
        await area.evaluate(el => el.scrollIntoView({block:"start",behavior:"instant"}));
        const file = path.join(dir, [browserName,width,colorScheme,state].join("-") + ".png");
        if (whole) await area.screenshot({path:file});
        else await page.screenshot({path:file});
      }
    }
  }
  await open(page);
  await calc(page);
  await capture("vide", ".import-entry button[type=submit]");
  await context.setOffline(true);
  await expect(page.getByText(/Hors ligne · Le calcul/u)).toBeVisible();
  await capture("hors-ligne", ".import-estimator");
  await context.setOffline(false);
  await fill(page, {...common, powerCv:"0", deliveryKm:"6000", co2Gkm:"113", massKg:"1609",
    dependentChildren:"3", seats:"5", familyIntervalEligible:"yes"});
  await calc(page);
  const power = page.locator("#import-powerCv");
  await expect(power).toBeFocused();
  await capture("erreur", "div:has(> #import-powerCv)");
  for (const colorScheme of ["light","dark"] as const) {
    await page.emulateMedia({colorScheme});
    const audit = await new AxeBuilder({page}).include("div:has(> #import-powerCv)").withTags(["wcag2aa","wcag21aa","wcag22aa"]).analyze();
    expect(audit.violations).toEqual([]);
  }
  await power.fill("5");
  await calc(page);
  for (const label of ["TVA française", "Contrôle technique", "Envoi du WW", "Remboursement familial"]) await post(page,label).click();
  await capture("resultat-integral", "section[aria-labelledby=import-result-title]", true);
  await page.setViewportSize({width:320,height:844});
  const zoom = await page.addStyleTag({content:"html {font-size:200%}"});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const titleLines = await page.locator("#import-result-title").evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.setStart(el.firstChild!, "Votre ".length);
    return range.getClientRects().length;
  });
  expect(titleLines).toBe(1);
  await result(page).screenshot({path:path.join(dir,browserName+"-320-200pct.png")});
  await zoom.evaluate(el => { el.parentNode?.removeChild(el); });
  await page.setViewportSize({width:794,height:1123});
  await page.emulateMedia({media:"print",colorScheme:"light"});
  await page.screenshot({path:path.join(dir,browserName+"-impression.png"),fullPage:true});
  await page.emulateMedia({media:"screen"});
  await page.locator("#import-deliveryKm").fill("25000");
  for (const name of ["plates","transport","ancillary"]) await page.locator("#expense-" + name).selectOption("absent");
  await calc(page);
  await expect(result(page)).toContainText("Total des frais à avancer · 360,76 €");
  await capture("total-exact", "section[aria-labelledby=import-result-title]", true);
  await page.locator("#import-corridor").selectOption("excluded");
  await calc(page);
  await capture("hors-perimetre", "#import-result-title");
  for (const [state, url] of [["lien-accepte",sharePath],["lien-refuse","/importation#importation?jeu=old"]] as const) {
    await page.goto(url);
    await expect(page.locator("#import-corridor")).toBeVisible();
    await capture(state, ".import-estimator");
  }
});
