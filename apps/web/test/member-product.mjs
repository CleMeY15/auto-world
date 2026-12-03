// Fixture-only process. Keep the product handler, scope and CSRF path unmodified.
import { existsSync } from "node:fs";
import http from "node:http";
import { makeCatalogueRows, filterOptions, modelsByBrand } from "./fixtures/private-catalog.mjs";
const socketPath = process.env.PRIVATE_WEB_SOCKET + ".reader";
const items = makeCatalogueRows().map(row => ({ ...row, images: [] }));
items[0].offer_price_history = true;
const parking = { source_listing_id: "lp-ABCD1234", title: "Renault Zoé", brand: "Renault", model: "Zoé",
  original_url: "https://www.leparking.fr/tools/ABCD1234/0/L/P.html", observed_at: "2026-12-03T00:00:00Z",
  price_amount_minor: 1200000, old_price_minor: null, year: 2020, mileage_km: 42000, images: [] };
const reader = http.createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  if (url.pathname === "/internal/catalog/100" && existsSync(socketPath + ".unavailable")) {
    response.writeHead(503).end();
    return;
  }
  if (url.pathname === "/internal/catalog/100/price-history") {
    if (existsSync(socketPath + ".history-unavailable")) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
      id: "100", expiresAt: new Date(Date.now() + 60000).toISOString().replace("Z", "000Z"), primaryPriceVerified: true, truncated: false,
      records: [{ at: "2026-11-22T12:00:00.000000Z", dateKind: "source_capture", cents: 1950000 },
        { at: "2026-11-20T12:00:00.000000Z", dateKind: "source_capture", cents: 2000000 }],
    })); return;
  }
  if (url.pathname.startsWith("/internal/leparking")) {
    const body = url.pathname === "/internal/leparking/presence" ? { present: true }
      : url.pathname === "/internal/leparking" ? { dataset: "autoworld/leparking", brands: ["Renault"],
        modelsByBrand: { Renault: ["Zoé"] }, filterOptions: { fuel: [], gearbox: [], body: [], color: [], upholstery: [] },
        items: [parking], next_cursor: null }
      : url.pathname === "/internal/leparking/" + parking.source_listing_id ? parking : null;
    response.writeHead(body ? 200 : 404, { "Content-Type": "application/json" }).end(JSON.stringify(body));
    return;
  }
  const body = url.pathname === "/internal/catalog"
    ? { dataset: "autoworld/leboncoin", brands: Object.keys(modelsByBrand), modelsByBrand, filterOptions,
      items: items.filter(item => !url.searchParams.has("brand") || item.brand === url.searchParams.get("brand")), next_cursor: null }
    : items.find(item => url.pathname === "/internal/catalog/" + item.source_listing_id);
  response.writeHead(body ? 200 : 404, { "Content-Type": "application/json" }).end(JSON.stringify(body));
});
await new Promise(resolve => reader.listen(socketPath, resolve));
const get = http.get;
http.get = (options, ...args) => get(options.socketPath === "/run/aw-private-catalog/reader.sock"
  ? { ...options, socketPath } : options, ...args);
await import("../../../infra/private-web/product.cjs");
