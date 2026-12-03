import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const recetteBuild = process.env.AUTO_WORLD_RECETTE_BUILD;
if (recetteBuild !== undefined && recetteBuild !== "0" && recetteBuild !== "1") {
  throw new Error("AUTO_WORLD_RECETTE_BUILD must be 0 or 1");
}
const basePath = recetteBuild === "1" ? "/recette" : "";

export default {
  basePath,
  env: { AUTO_WORLD_DEMO_BASE_PATH: basePath },
  poweredByHeader: false,
  reactStrictMode: true,
  outputFileTracingRoot: root,
  turbopack: { root },
  async redirects() {
    return basePath ? [{ source: "/", destination: "/demo", permanent: false }] : [];
  },
  async headers() {
    return [{
      source: "/catalogue/:path*",
      headers: [
        { key: "X-DNS-Prefetch-Control", value: "off" },
        { key: "Content-Security-Policy", value: "img-src 'self' https://img.leboncoin.fr/api/v1/lbcpb1/images/ https://cloud.leparking.fr https://img.leparking.fr" },
      ],
    }, {
      source: "/catalogue/:path*",
      has: [{ type: "query", key: "source", value: "leparking" }],
      headers: [{ key: "Content-Security-Policy", value: "img-src 'self' https://cloud.leparking.fr https://img.leparking.fr" }],
    }, {
      source: "/carte-grise",
      headers: [{ key: "X-DNS-Prefetch-Control", value: "off" }],
    }, {
      source: "/importation",
      headers: [{ key: "X-DNS-Prefetch-Control", value: "off" }],
    }, {
      // TASK-0209: the pasted listing never leaves the page. No outbound fetch, form post or remote image.
      source: "/analyser",
      headers: [
        { key: "X-DNS-Prefetch-Control", value: "off" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Content-Security-Policy", value: "connect-src 'self'; img-src 'self' data:; form-action 'none'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'" },
      ],
    }, {
      source: "/historique-vehicule",
      headers: [{ key: "X-DNS-Prefetch-Control", value: "off" }],
    }];
  },
};
