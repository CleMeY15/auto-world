import type { GetServerSideProps } from "next";
import { queryFields } from "../../catalogue/window";
import { parkingId } from "../../catalogue/listing-id";
import Head from "next/head";
import { Banner, ChevronLeftIcon } from "@auto-world/design-system";
import { leboncoinCatalogueEnabled, privateCatalogEnabled } from "../../catalogue/mode";
import { validScope } from "../../catalogue/favorites";
import { fetchDetail, isListingId, pageWindow, windowPath, type Publication } from "../../catalogue/reader";
import { countryRedirect, resultHref, resultPageIds } from "../../catalogue/result-page";
import { CatalogueFrame } from "../../app/catalogue/frame";
import { PublicationDetail } from "../../app/catalogue/[id]/publication";
import CatalogNotFound from "../../app/catalogue/not-found";
import { ResultLink } from "../../app/catalogue/result-link";
import { ResultNavigation } from "../../app/catalogue/result-navigation";
import { PrivateSession } from "../../app/private-session";

type Detail = {
  id: string;
  ids: string[] | null;
  search: string;
  fromFavorites: boolean;
  back: string;
  retry: string;
  result: { kind: "available"; item: Publication } | { kind: "missing" | "unavailable" };
};
type Props = { parkingOnly: boolean; member: boolean; scope: string | null; detail: Detail | null };

// The HTTP status and the visible document must describe the same reader result,
// including when the browser never loads the client scripts.
export const getServerSideProps: GetServerSideProps<Props> = async ({ params, req, res, resolvedUrl }) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (!privateCatalogEnabled()) return { notFound: true };
  const parkingOnly = !leboncoinCatalogueEnabled();
  const member = req.headers["x-aw-member-library"] === "1";
  const header = req.headers["x-aw-favorites-scope"];
  const scope = validScope(header) ? header : null;

  const url = new URL(resolvedUrl, "http://localhost");
  const query = url.searchParams;
  const fields = queryFields(query);
  const canonical = countryRedirect(url.pathname, fields);
  if (canonical) return { redirect: { destination: canonical, permanent: true } };
  const criterionKeys = [...query.keys()].filter(key => key !== "parcours" && key !== "pays");
  const repeatedCriteria = new Set(criterionKeys).size !== criterionKeys.length;
  const { parcours, depuis, ...criteria } = fields;
  const window = pageWindow(criteria);
  const id = window?.source ? parkingId(params?.id) : params?.id;
  if (!/^\d+$/u.test(String(params?.id)) || !isListingId(id) || repeatedCriteria || (depuis !== undefined && depuis !== "favoris") || !window) {
    res.statusCode = 404;
    return { props: { parkingOnly, member, scope, detail: null } };
  }
  const fromFavorites = depuis === "favoris";
  const ids = !fromFavorites && query.getAll("parcours").length === 1 ? resultPageIds(parcours, id, window.limit) : null;
  let result: Detail["result"];
  try {
    const item = await fetchDetail(id);
    if (!item) res.statusCode = 404;
    result = item ? { kind: "available", item } : { kind: "missing" };
  } catch {
    if (window.source) res.statusCode = 503;
    result = { kind: "unavailable" };
  }
  const back = windowPath(window, fromFavorites ? "favoris" : undefined);
  const path = windowPath(window, id);
  const retry = fromFavorites ? path + (path.includes("?") ? "&" : "?") + "depuis=favoris" : path;
  const search = ids ? resultHref("", url.search, "") : "";
  return { props: { parkingOnly, member, scope, detail: { id, ids, search, fromFavorites, back, retry, result } } };
};

function DetailContent({ detail }: { detail: Detail }) {
  const { id, ids, search, fromFavorites, back, retry, result } = detail;
  if (result.kind === "missing" && !ids && !fromFavorites) return <CatalogNotFound />;
  return <>
    {ids ? <ResultNavigation ids={ids} id={id} search={search} />
      : <a className="site-nav catalogue-back" href={back}><ChevronLeftIcon />{fromFavorites ? "Retour aux favoris" : "Retour aux annonces"}</a>}
    {result.kind === "available" ? <PublicationDetail item={result.item} /> : result.kind === "missing"
      ? <><h1>Annonce introuvable</h1><p>Cette annonce n’est plus disponible.</p></>
      : <><h1>Annonce indisponible</h1><Banner tone="warning">
        <p>La fiche ne peut pas être chargée pour le moment.</p>
        {ids ? <ResultLink retry className="site-nav" ids={ids.join(",")} path={"/catalogue/" + id} search={search}>Réessayer</ResultLink>
          : <a className="site-nav" href={retry}>Réessayer</a>}
      </Banner></>}
  </>;
}

export default function PublicationPage({ parkingOnly, member, scope, detail }: Props) {
  return <>
    <Head>
      <title>Catalogue privé — AutoFindex</title>
      <meta name="description" content="Annonces automobiles observées par AutoFindex." />
      <meta name="robots" content="noindex, nofollow" />
      <meta name="referrer" content="no-referrer" />
    </Head>
    <CatalogueFrame parkingOnly={parkingOnly} member={member} scope={scope}>{detail ? <DetailContent detail={detail} /> : <CatalogNotFound />}</CatalogueFrame>
    {process.env.NEXT_PUBLIC_PRIVATE_WEB === "1" && <PrivateSession />}
  </>;
}
