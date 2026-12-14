// The catalogue uses its normal Unix socket protocol against these fixture rows.
import { existsSync } from "node:fs";
import http from "node:http";
const socketPath = process.env.PRIVATE_WEB_SOCKET + ".reader";
const item = { source_listing_id: "lp-ABCD1234", title: "Renault Zoé", brand: "Renault", model: "Zoé",
  original_url: "https://www.leparking.fr/tools/ABCD1234/0/L/P.html", observed_at: "2026-12-03T00:00:00Z",
  price_amount_minor: 1200000, old_price_minor: null, year: 2020, mileage_km: 42000, country: "FR", images: [] };
const second = { ...item, source_listing_id: "lp-ZZZZ0000", title: "Renault Clio", model: "Clio",
  original_url: "https://www.leparking.fr/tools/ZZZZ0000/0/L/P.html" };
const reader = http.createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  const detail = "/internal/leparking/" + item.source_listing_id;
  if (pathname === detail && existsSync(socketPath + ".unavailable")) return response.writeHead(503).end();
  const body = {
    "/internal/leparking/presence": { present: true },
    "/internal/leparking/count": { count: 1, capped: false },
    "/internal/leparking/models": { models: ["Zoé"] },
    "/internal/leparking": { dataset: "autoworld/leparking", brands: ["Renault"], modelsByBrand: { Renault: ["Zoé"] },
      filterOptions: { fuel: [], gearbox: [], body: [], color: [], upholstery: [] },
      countries: [{ country: "FR", total: 1 }], items: [item], next_cursor: null },
    [detail]: existsSync(socketPath + ".revoked") ? null : item,
    ["/internal/leparking/" + second.source_listing_id]: second,
  }[pathname];
  response.writeHead(body ? 200 : 404, { "Content-Type": "application/json" }).end(JSON.stringify(body ?? null));
});
await new Promise(resolve => reader.listen(socketPath, resolve));
const get = http.get;
http.get = (options, ...args) => get(options.socketPath === "/run/aw-private-catalog/reader.sock"
  ? { ...options, socketPath } : options, ...args);
await import("../../../infra/private-web/product.cjs");
