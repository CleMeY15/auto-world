import { validScope } from "../../../catalogue/favorites.ts";
import { privateCatalogEnabled } from "../../../catalogue/mode.ts";
import { queryFields } from "../../../catalogue/window.ts";
import { isParkingId } from "../../../catalogue/listing-id.ts";
import { fetchPriceHistory, pageWindow, parkingPreview, priceHistoryEnabled } from "../../../catalogue/reader.ts";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!privateCatalogEnabled() || !validScope(request.headers.get("x-aw-favorites-scope"))) {
    return new Response(null, { status: 403, headers });
  }
  const query = new URL(request.url).searchParams;
  const models = query.get("facet") === "models";
  if (query.getAll("facet").length > 1 || query.getAll("source").length > 1) return new Response(null, { status: 400, headers });
  if (query.get("facet") === "historique") {
    if (!priceHistoryEnabled()) return new Response(null, { status: 404, headers });
    const id = query.get("id");
    if (query.size !== 2 || !isParkingId(id)) return new Response(null, { status: 400, headers });
    try {
      const history = await fetchPriceHistory(id, request.signal);
      return history ? Response.json(history, { headers }) : new Response(null, { status: 404, headers });
    } catch {
      return new Response(null, { status: 503, headers });
    }
  }
  if (models) query.delete("facet");
  const window = pageWindow({ ...queryFields(query), source: "leparking" });
  if (!window || window.after || (models && (!window.brand || query.size !== 1))) return new Response(null, { status: 400, headers });
  try {
    return Response.json(await parkingPreview(window, models, request.signal), { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
