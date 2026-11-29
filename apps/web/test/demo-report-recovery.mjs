// Run after the web build. Only the server's synthetic listing read is replaced.
/* global Response, document */
import assert from "node:assert/strict";
import http from "node:http";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { mock, test } from "node:test";
import next from "next";
import { chromium, expect, webkit } from "@playwright/test";

const id = "lst_5696220ef97cf2af439e0279456ea36c70dd3df4e97b4455fc1577fa81aa8863";
const path = `/demo/rapports/${id}/b2-kilometrage`;
const readerAddress = path + "?lecture=exemple";
const listing = `/demo#detail/${id}`;
const envelope = { schemaVersion: 2, requestId: "req_" + "a".repeat(32) };
const unknown = { status: "unavailable" };
function detail(fixtureVersion) {
  return { ...envelope, data: {
    schemaVersion: 2, dataMode: "synthetic", fixtureVersion, dataAsOf: new Date().toISOString(),
    taxonomyRelease: { catalogId: "taxcat_fixture", releaseId: "taxrel_fixture", revision: 1 },
    state: "complete", totalCount: 1, results: [{ listingId: id, availability: "active", price: unknown,
      mileage: unknown, evidence: [], description: unknown, descriptionEvidence: [] }],
  } };
}

test("the B2 reader recovers only after a validated listing read", async (t) => {
  process.env.AUTO_WORLD_DEMO = "1";
  process.env.AUTO_WORLD_WEB_BACKEND = "offline";
  const app = next({ dev: false, hostname: "127.0.0.1", dir: fileURLToPath(new URL("../", import.meta.url)) });
  await app.prepare();
  t.after(() => app.close());
  let reply;
  let reads = 0;
  const fetch = globalThis.fetch;
  const upstream = mock.method(globalThis, "fetch", (url, options) => {
    if (String(url) === `http://127.0.0.1:3210/v2/demo/listings/${id}`) { reads++; return reply(); }
    assert.ok(!String(url).startsWith("http://127.0.0.1:3210/"), "unexpected fixture request");
    return fetch(url, options);
  });
  t.after(() => upstream.mock.restore());
  const server = http.createServer(app.getRequestHandler());
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const base = "http://127.0.0.1:" + server.address().port;
  async function check(status, route = path) {
    const response = await fetch(base + route);
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const html = await response.text();
    assert.doesNotMatch(html, /34 500 km|Provenance déclarée|Consulter l’exemple HistoVec|"observation"|"otherReports"/);
    assert.match(html, status === 404 ? /Page introuvable/ : /Rapport temporairement indisponible/);
  }

  await check(404, path.replace("b2-kilometrage", "b1-entretien"));
  process.env.AUTO_WORLD_DEMO = "0";
  await check(404);
  process.env.AUTO_WORLD_DEMO = "1";
  assert.equal(reads, 0);
  reply = () => Response.json({ ...envelope, error: { code: "not_found" } }, { status: 404 });
  await check(404);
  reply = () => Response.json(detail("synthetic-description-v3"));
  await check(404);
  reply = () => { throw new TypeError("offline"); };
  await check(503);
  reply = () => Response.json({}, { status: 404 });
  await check(503);

  const artifacts = new URL("../test-results/demo-report-recovery/", import.meta.url);
  await mkdir(artifacts, { recursive: true });
  for (const [engine, width, height, javaScriptEnabled] of [[chromium, 390, 844, true], [webkit, 390, 844, true], [chromium, 1440, 900, false]]) {
    const browser = await engine.launch();
    t.after(() => browser.close());
    reply = () => Response.json({ ...envelope, error: { code: "read_unavailable" } }, { status: 503 });
    const context = await browser.newContext({ viewport: { width, height }, javaScriptEnabled });
    const origin = await context.newPage();
    // The dedicated reader opens in a fresh tab with the same marker as the listing link.
    await origin.route(url => url.pathname === "/demo", route => route.fulfill({
      contentType: "text/html",
      body: `<a href="${readerAddress}#depuis-annonce" target="_blank" rel="noopener noreferrer">Lire</a>`,
    }));
    await origin.goto(base + listing);
    async function openReader() {
      const [page] = await Promise.all([origin.waitForEvent("popup"), origin.getByText("Lire").click()]);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rapport temporairement indisponible");
      if (javaScriptEnabled) await expect(page).toHaveURL(base + readerAddress);
      return page;
    }
    const first = await openReader();
    const firstBack = first.getByRole("link", { name: "Retour à l’annonce" });
    await firstBack.focus();
    if (javaScriptEnabled) {
      await Promise.all([first.waitForEvent("close", { timeout: 5000 }), first.keyboard.down("Enter")]);
      await expect(origin).toHaveURL(base + listing);
    } else {
      await first.keyboard.press("Enter");
      await expect(first).toHaveURL(base + listing);
      await first.close();
    }
    const reader = await openReader();
    const back = reader.getByRole("link", { name: "Retour à l’annonce" });
    await expect(back).toHaveAttribute("href", listing);
    assert.equal(await reader.evaluate(() => document.documentElement.scrollWidth), width);
    const retry = reader.getByRole("link", { name: "Réessayer" });
    await back.focus();
    await reader.keyboard.press("Tab");
    await expect(retry).toBeFocused();
    await reader.screenshot({ path: fileURLToPath(new URL(`${engine.name()}-${width}.png`, artifacts)) });
    reply = () => Response.json(detail("synthetic-description-v2"));
    const [response] = await Promise.all([reader.waitForNavigation(), reader.keyboard.press("Enter")]);
    assert.equal(response.status(), 200);
    await expect(reader).toHaveURL(base + readerAddress);
    await expect(reader.getByRole("heading", { level: 1 })).toHaveText("Exemple de rapport carVertical");
    await expect(reader.locator("article")).toContainText("34 500 km");
    await expect(reader.locator(".report-source")).toContainText("Vendeur");
    if (javaScriptEnabled) {
      await reader.reload();
      await Promise.all([reader.waitForEvent("close", { timeout: 5000 }), back.click()]);
      await expect(origin).toHaveURL(base + listing);
    } else {
      await back.focus();
      await reader.keyboard.press("Enter");
      await expect(reader).toHaveURL(base + listing);
    }
    await context.close();
  }
});
