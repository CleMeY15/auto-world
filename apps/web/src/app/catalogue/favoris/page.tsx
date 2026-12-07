import { headers } from "next/headers";
import { sharedComparisonIds, validScope } from "../../../catalogue/favorites";
import { Comparison } from "./comparison";
import { countryRedirect } from "../../../catalogue/result-page";
import { notFound, permanentRedirect } from "next/navigation";
import { pageWindow, windowPath } from "../../../catalogue/reader";
import { SavedCollection } from "./collection";

export default async function FavoritesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  if (Object.hasOwn(params, "comparer")) {
    const ids = Object.keys(params).length === 1 ? sharedComparisonIds(params.comparer) : null;
    const scope = (await headers()).get("x-aw-favorites-scope");
    if (!ids || !validScope(scope)) return <>
      <h1>Comparaison indisponible</h1>
      <p>{ids ? "Votre session a expiré. Reconnectez-vous pour ouvrir la comparaison." : "Ce lien de comparaison est invalide."}</p>
      <a className="site-nav catalogue-back" href="/catalogue/favoris">Retour aux favoris</a>
    </>;
    return <Comparison key={ids.join(",") + scope} ids={ids} scope={scope} favoritesHref="/catalogue/favoris" received />;
  }
  const canonical = countryRedirect("/catalogue/favoris", params);
  if (canonical) permanentRedirect(canonical);
  const criteria = pageWindow(params);
  if (!criteria) notFound();
  const back = windowPath(criteria);
  return <SavedCollection key={back} query={back.split("?")[1] ?? ""} back={back} />;
}
