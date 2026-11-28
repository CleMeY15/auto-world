// Run from a private web build. The only server listens on an ephemeral loopback port.
import assert from "node:assert/strict";
import http from "node:http";
import { mkdir } from "node:fs/promises";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";
import next from "next";

const photos = ["a", "b", "c"].map(letter =>
  "https://img.leboncoin.fr/api/v1/lbcpb1/images/aa/bb/cc/" + letter.repeat(40) + ".jpg");
const directory = new URL("../test-results/detail-photo-gestures/", import.meta.url);
await mkdir(directory, { recursive: true });

process.env.NODE_ENV = "production";
process.env.AUTOFIND_PRIVATE_CATALOG = "1";
const app = next({ dir: fileURLToPath(new URL("../", import.meta.url)), dev: false });
const handle = app.getRequestHandler();
const server = http.createServer((req, res) => {
  const fixture = /^\/internal\/catalog\/(157[013])$/u.exec(req.url);
  if (!fixture) return handle(req, res);
  const id = fixture[1];
  res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
    source_listing_id: id, source_label: "Leboncoin", source_url: "https://www.leboncoin.fr/ad/voitures/" + id,
    brand: "Modèle", model: "de test", observed_at: "2026-11-22T12:00:00Z", year: 2022,
    price_amount_minor: null, price_currency: null, mileage_km: null, images: photos.slice(0, Number(id.at(-1))),
  }));
});

async function swipe(cdp, image, dx, dy) {
  await image.scrollIntoViewIfNeeded();
  const box = await image.boundingBox();
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (const fraction of [0.5, 1]) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove", touchPoints: [{ x: x + dx * fraction, y: y + dy * fraction }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

await app.prepare();
await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const base = "http://127.0.0.1:" + port;
const get = http.get;
const reader = mock.method(http, "get", (options, ...args) => {
  if (options.socketPath === "/run/aw-private-catalog/reader.sock") {
    return get({ ...options, socketPath: undefined, hostname: "127.0.0.1", port }, ...args);
  }
  return get(options, ...args);
});
let browser;
try {
  browser = await chromium.launch();
  for (const mobile of [true, false]) {
    const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 };
    const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce" });
    const requests = [];
    const unexpected = [];
    await page.route("**/*", route => {
      const url = route.request().url();
      if (url.startsWith(base + "/")) return route.continue();
      const number = photos.indexOf(url) + 1;
      if (!number) {
        unexpected.push(url);
        return route.abort();
      }
      requests.push(url);
      return route.fulfill({ contentType: "image/svg+xml", body:
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
          <rect width="480" height="360" fill="#d9e3e5"/>
          <text x="240" y="190" text-anchor="middle" font-family="sans-serif" font-size="24">Photo de test ${number}</text>
        </svg>` });
    });
    await page.goto(base + "/catalogue/1573");
    const gallery = page.locator("#catalogue-gallery-view");
    const image = gallery.getByRole("img");
    const caption = gallery.locator("figcaption[aria-live='polite'][aria-atomic='true']");
    const original = gallery.getByRole("link", { name: "Ouvrir cette photo sur Leboncoin" });
    const nextButton = gallery.getByRole("button", { name: "Suivante" });
    const previous = gallery.getByRole("button", { name: "Précédente" });
    async function selected(number) {
      await expect(caption).toHaveText(`Photo ${number} sur 3 · Leboncoin`);
      await expect(original).toHaveAttribute("href", photos[number - 1]);
      await expect(image).toHaveAttribute("src", photos[number - 1]);
      await image.evaluate(img => img.decode());
    }
    await selected(1);
    await expect(gallery.getByText("Chargement de la photo…")).toHaveCount(0);
    assert.deepEqual(requests, [photos[0]]);
    if (mobile) {
      const cdp = await page.context().newCDPSession(page);
      await swipe(cdp, image, 90, 0);
      await swipe(cdp, image, -25, 0);
      await selected(1);
      await image.scrollIntoViewIfNeeded();
      const beforeScroll = await page.evaluate(() => globalThis.scrollY);
      await swipe(cdp, image, -20, -90);
      await expect.poll(() => page.evaluate(() => globalThis.scrollY)).toBeGreaterThan(beforeScroll);
      await selected(1);
      await swipe(cdp, image, -110, 5);
      await selected(2);
      assert.deepEqual(requests, photos.slice(0, 2));
      await swipe(cdp, image, -110, 0);
      await selected(3);
      await swipe(cdp, image, -110, 0);
      await selected(3);
      await expect(nextButton).toHaveAttribute("aria-disabled", "true");
      await swipe(cdp, image, 110, 0);
    } else {
      await previous.focus();
      await page.keyboard.press("ArrowLeft");
      await selected(1);
      await page.keyboard.press("ArrowRight");
      await selected(2);
      await expect(previous).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await selected(1);
      await nextButton.click();
    }
    await selected(2);
    await expect(original).toHaveAttribute("referrerpolicy", "no-referrer");
    await gallery.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    assert(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
    await page.screenshot({ path: fileURLToPath(new URL(mobile ? "mobile.png" : "desktop.png", directory)) });
    if (mobile) {
      await page.goto(base + "/catalogue/1571");
      await expect(image).toHaveAttribute("src", photos[0]);
      await expect(nextButton).toHaveCount(0);
      await page.goto(base + "/catalogue/1570");
      await expect(page.getByText("Aucune photo disponible")).toBeVisible();
      await expect(gallery).toHaveCount(0);
    }
    assert.deepEqual(unexpected, []);
    await page.context().close();
    console.log(mobile ? "PASS mobile detail gestures" : "PASS desktop detail controls");
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  reader.mock.restore();
  await app.close();
}
