import { favoriteIds, validScope, type ComparedFavorite, type FavoriteRow } from "../../../../catalogue/favorites";
import { privateCatalogEnabled } from "../../../../catalogue/mode";
import { fetchDetail } from "../../../../catalogue/reader";
import { formatPrice } from "../../format";

// Format the integer and fractional parts separately: even the largest admitted
// integer amount retains its last cent without a floating-point division.
const euros = new Intl.NumberFormat("fr-FR");
function exactPrice(minor: number) {
  const amount = BigInt(minor);
  return euros.format(amount / 100n) + "," + String(amount % 100n).padStart(2, "0") + " €";
}

export async function POST(request: Request) {
  const scope = request.headers.get("x-aw-favorites-scope");
  if (!privateCatalogEnabled() || !validScope(scope)) return new Response(null, { status: 403 });
  // The edge caps request bodies at 16 KiB and only forwards same-origin POSTs.
  if (request.headers.get("content-type") !== "application/json") return new Response(null, { status: 415 });
  const body = await request.text();
  if (body.length > 512) return new Response(null, { status: 413 });
  let data;
  try { data = JSON.parse(body); } catch { return new Response(null, { status: 400 }); }
  if (data?.scope !== scope) return new Response(null, { status: 403 });
  if (!favoriteIds(data.ids)) return new Response(null, { status: 400 });
  if (data.compare === true && (data.ids.length < 2 || data.ids.length > 3)) return new Response(null, { status: 400 });
  const rows = await Promise.all(data.ids.map(async (id: string): Promise<FavoriteRow | ComparedFavorite> => {
    try {
      const item = await fetchDetail(id);
      if (item && data.compare === true) return {
        id: item.id, label: item.label, priceMinor: item.price,
        priceLabel: item.price === null ? formatPrice(item) : exactPrice(item.price),
        year: item.year, km: item.km, fuel: item.features.fuel ?? null,
        sourceUrl: item.sourceUrl, observedAt: item.observedAt, dateKind: item.dateKind,
      };
      return item ? { status: "available", label: item.label, year: item.year, price: formatPrice(item) }
        : { status: "missing" };
    } catch { return { status: "failed" }; }
  }));
  if (data.compare === true && rows.some(row => "status" in row)) {
    return new Response(null, { status: rows.some(row => "status" in row && row.status === "failed") ? 503 : 409,
      headers: { "Cache-Control": "private, no-store" } });
  }
  return Response.json(rows, { headers: { "Cache-Control": "private, no-store" } });
}
