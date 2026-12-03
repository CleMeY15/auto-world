import { historyForClient } from "../../../../catalogue/offer-price-history";
import { validScope } from "../../../../catalogue/favorites";
import { isParkingId, isListingId } from "../../../../catalogue/listing-id";
import { privateCatalogEnabled } from "../../../../catalogue/mode";
import { fetchOfferHistory } from "../../../../catalogue/reader";

const headers = { "Cache-Control": "private, no-store" };
const reject = (status: number) => new Response(null, { status, headers });

export async function POST(request: Request) {
  const scope = request.headers.get("x-aw-favorites-scope");
  if (!privateCatalogEnabled() || !validScope(scope)) return reject(403);
  if (request.headers.get("content-type") !== "application/json") return reject(415);
  const stream = request.body?.getReader();
  if (!stream) return reject(400);
  const chunks: Uint8Array[] = [];
  let length = 0;
  let input;
  try {
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      length += value.length;
      if (length > 512) { await stream.cancel(); return reject(413); }
      chunks.push(value);
    }
    input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch { return reject(400); }
  if (input?.scope !== scope) return reject(403);
  if (Object.keys(input).length !== 2 || !isListingId(input.id) || isParkingId(input.id)) return reject(400);
  try {
    const history = await fetchOfferHistory(input.id);
    return history ? Response.json(historyForClient(history), { headers }) : reject(409);
  } catch { return reject(503); }
}
