const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { domainToASCII } = require("node:url");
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
  const mail = (...args) => execFileSync("python3", ["test/mail_probe.py", ...args]);
  const login = async (page, name) => {
    await page.getByLabel("Identifiant").fill(name);
    await page.getByLabel("Mot de passe").fill(password);
    await button(page, "Se connecter").click();
  };
  const address = name => name + "@" + domainToASCII("privé.example.test");
  const request = async (name, { capture = false, expire = false } = {}) => {
    await member.goto("/acces/demande");
    await member.getByLabel("Identifiant").fill(name);
    await member.getByLabel("Adresse e-mail").fill(address(name));
    await member.getByLabel("Mot de passe").fill(password);
    await member.getByLabel("Motif (facultatif)").fill("Je souhaite comparer les annonces.");
    await member.getByRole("checkbox").check();
    await button(member, "Envoyer la demande").click();
    await expect(member.getByRole("heading")).toHaveText("Demande reçue");
    if (capture) await inspect(member, "reception");
    const link = mail("link", address(name)).toString().trim();
    if (expire) mail("expire", name);
    await member.goto(link);
    if (expire) {
      await expect(member.getByRole("heading")).toHaveText("Lien expiré ou déjà utilisé");
      await inspect(member, "lien-expire");
      return;
    }
    if (capture) await inspect(member, "adresse-a-confirmer");
    await member.getByLabel("Mot de passe").fill(password);
    await button(member, "Confirmer mon adresse").click();
    await expect(member.getByRole("heading")).toHaveText("Adresse e-mail confirmée");
    if (capture) await inspect(member, "adresse-confirmee");
    mail("admin@example.test", "/admin/acces");
  };
  const captured = new Map();
  const inspect = async (page, name) => {
    const timing = await page.evaluate(() => performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd);
    assert.ok(timing > 0 && timing < 2000, name + " DOM ready outside 2 s local budget");
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      for (const scheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme: scheme });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const audit = await new AxeBuilder({ page }).analyze();
        assert.deepEqual(audit.violations.map(v => [v.id, v.nodes.map(n => n.target)]), []);
        if (process.env.PRIVATE_WEB_EVIDENCE) {
          mkdirSync(process.env.PRIVATE_WEB_EVIDENCE, { recursive: true });
          const filename = [name, engine, width, scheme].join("-") + ".png";
          const png = await page.screenshot({path: path.join(process.env.PRIVATE_WEB_EVIDENCE, filename), fullPage: true});
          const digest = createHash("sha256").update(png).digest("hex");
          const key = [width, scheme, digest].join("-");
          assert.ok(!captured.has(key), filename + " reproduit l’état " + captured.get(key));
          captured.set(key, name);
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
    await member.goto("/acces/demande");
    await member.locator("form").evaluate(form => { form.noValidate = true; form.requestSubmit(); });
    await expect(member.getByRole("alert")).toBeFocused();
    await inspect(member, "erreurs");
    await request(name, { capture: true });
    await member.goto("/acces/connexion");
    await login(member, name);
    await expect(member.getByRole("alert")).toContainText("Identifiant ou mot de passe incorrect");
    await inspect(member, "connexion-inactive");
    await staff.goto("/admin/acces");
    await login(staff, "invite");
    await inspect(staff, "administration");
    await button(staff, "Approuver").click();
    await expect(staff.getByText(/Domaine internationalisé/)).toContainText(address(name));
    await inspect(staff, "confirmation");
    const stale = await admin.newPage();
    await stale.goto("/admin/acces");
    await button(staff, "Confirmer").click();
    await button(stale, "Approuver").click();
    await expect(stale.getByRole("heading")).toHaveText("Demande déjà traitée");
    await inspect(stale, "conflit");
    await stale.close();
    await staff.reload();
    await staff.getByText("Historique des décisions").click();
    await expect(staff.getByText(/· Approuvé/)).toBeVisible();
    await inspect(staff, "historique");
    mail("fail");
    await staff.reload();
    await expect(staff.getByText(/E-mail non envoyé/)).toBeVisible();
    await inspect(staff, "courrier-echoue");
    await button(staff, "Renvoyer les e-mails non envoyés").click();
    await inspect(staff, "renvoi");
    mail(address(name), "https://autofind.tech/acces/connexion");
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
    mail(address(refused), "refusée");
    await member.goto("/acces/connexion");
    await login(member, refused);
    await expect(member.getByRole("alert")).toContainText("Identifiant ou mot de passe incorrect");
    await request("expire-" + engine, { expire: true });
    mail("age");
    await staff.getByRole("button", {name: "Supprimer le compte"}).first().click();
    await expect(staff.getByRole("heading")).toHaveText("Confirmer votre identité");
    await inspect(staff, "session-ancienne");
    // Trigger the real nginx response through a top-level form navigation.
    await member.goto("/acces/demande");
    for (let attempt = 0; attempt < 12; attempt++) {
      const response = await visitor.request.post("/acces/demande", {headers: {Origin: base}});
      if (response.status() === 429) break;
      assert.equal(response.status(), 403);
    }
    const limited = member.waitForResponse(r => r.url().endsWith("/acces/demande") && r.status() === 429);
    await member.locator("form").evaluate(form => form.submit());
    await limited;
    await expect(member.getByRole("heading")).toHaveText("Réessayez plus tard");
    await inspect(member, "limite-429");
    console.log("PASS", engine, "demande, tri administratif, courriers, accès Next, révocation, refus, axe et clavier");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
