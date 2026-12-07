const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const path = require("node:path");
const { chromium, webkit, expect } = require("../../../apps/web/node_modules/@playwright/test");
const { default: AxeBuilder } = require("../../../apps/web/node_modules/@axe-core/playwright");

async function main() {
  const engine = process.argv[2];
  const browser = await ({ chromium, webkit })[engine].launch();
  const base = process.env.TEST_URL;
  const password = process.env.TEST_PASSWORD;
  const options = { viewport: {width: 390, height: 844}, ignoreHTTPSErrors: true, baseURL: base, javaScriptEnabled: true };
  const visitor = await browser.newContext(options);
  const admin = await browser.newContext(options);
  const member = await visitor.newPage();
  const staff = await admin.newPage();
  const button = (page, name) => page.getByRole("button", { name, exact: true });
  const mail = (recipient, fragment) => execFileSync("python3", ["test/mail_probe.py", recipient, fragment]);
  const login = async (page, name) => {
    await page.getByLabel("Identifiant").fill(name);
    await page.getByLabel("Mot de passe").fill(password);
    await button(page, "Se connecter").click();
  };
  const request = async (name) => {
    await member.goto("/acces/demande");
    await member.getByLabel("Identifiant").fill(name);
    await member.getByLabel("Adresse e-mail").fill(name + "@example.test");
    await member.getByLabel("Mot de passe").fill(password);
    await member.getByLabel("Motif (facultatif)").fill("Je souhaite comparer les annonces.");
    await member.getByRole("checkbox").check();
    await button(member, "Envoyer la demande").click();
    await expect(member.getByRole("heading")).toHaveText("Demande reçue");
    mail("admin@example.test", "/admin/acces");
  };
  const inspect = async (page, name) => {
    const timing = await page.evaluate(() => performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd);
    assert.ok(timing > 0 && timing < 2000, name + " DOM ready outside 2 s local budget");
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (const scheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme: scheme });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const audit = await new AxeBuilder({ page }).analyze();
        assert.deepEqual(audit.violations.map(v => v.id), []);
        if (process.env.PRIVATE_WEB_EVIDENCE) {
          mkdirSync(process.env.PRIVATE_WEB_EVIDENCE, { recursive: true });
          await page.screenshot({path: path.join(process.env.PRIVATE_WEB_EVIDENCE, [name, engine, width, scheme].join("-") + ".png"), fullPage: true});
        }
      }
    }
  };
  try {
    await member.goto("/");
    await member.getByRole("link", { name: "Demander un accès" }).click();
    await inspect(member, "demande");
    await member.setViewportSize({width: 320, height: 740});
    await member.addStyleTag({content: ":root {font-size:200%}"});
    assert.ok(await member.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await member.getByRole("link", {name: "AutoFindex, accueil"}).focus();
    await member.keyboard.press("Tab");
    await expect(member.getByLabel("Identifiant")).toBeFocused();
    const name = "camille-" + engine;
    await request(name);
    await member.goto("/acces/connexion");
    await login(member, name);
    await expect(member.getByRole("alert")).toContainText("en attente");
    await staff.goto("/admin/acces");
    await login(staff, "invite");
    await inspect(staff, "administration");
    await button(staff, "Approuver").click();
    mail(name + "@example.test", "https://autofind.tech/acces/connexion");
    await member.goto("/acces/connexion");
    await login(member, name);
    await expect(member).toHaveURL(base + "/demo");
    await member.getByRole("link", {name: "Se déconnecter"}).waitFor();
    assert.equal((await visitor.request.get("/admin/acces")).status(), 403);
    await button(staff, "Révoquer").click();
    await button(staff, "Confirmer").click();
    assert.equal((await visitor.request.get("/demo")).status(), 401);
    const refused = "dominique-" + engine;
    await request(refused);
    await staff.goto("/admin/acces");
    await button(staff, "Refuser").click();
    await staff.getByLabel("Motif du refus (facultatif, interne)").fill("Période de test");
    await button(staff, "Confirmer").click();
    mail(refused + "@example.test", "refusée");
    await member.goto("/acces/connexion");
    await login(member, refused);
    await expect(member.getByRole("alert")).toContainText("refusé");
    if (engine === "webkit") {
      let status;
      for (let attempt = 0; attempt < 12 && status !== 429; attempt++) {
        const response = await visitor.request.post("/acces/demande", {headers: {Origin: base}});
        status = response.status();
        assert.ok(status === 403 || status === 429);
      }
      assert.equal(status, 429);
    }
    console.log("PASS", engine, "demande, tri administratif, courriers, accès Next, révocation, refus, axe et clavier");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
