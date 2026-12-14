import { AnalyserLink } from "../analyser-link";
import { listingCopilotEnabled } from "../../analyser/flag";
import { ParkingLink } from "./parking-link";
import { Suspense } from "react";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Banner, Button, CloseIcon, SearchIcon, Skeleton } from "@auto-world/design-system";
import { leboncoinCatalogueEnabled, privateCatalogEnabled } from "../../catalogue/mode";
import { parkingPresent, fetchList, maxQueryLength, nextWindow, pageWindow, previousWindow, windowPath, type PageWindow } from "../../catalogue/reader";
import { activeCriteria } from "./criteria";
import { formatKm, formatPrice } from "./format";
import { DirectChoice, DirectComparison } from "./direct-comparison";
import { FavoriteButton, FavoriteNotice } from "./favorites";
import { countryRedirect, resultSearch } from "../../catalogue/result-page";
import { RestoreResultFocus } from "./result-link";
import { ListingCard } from "./list-photos";
import { FilterPanel, SortResults } from "./filters";

import { memberSearchPath } from "../../catalogue/search-share";
import { SearchShare } from "./search-share";

function Pagination({ window, next, empty }: { window: PageWindow; next: string | null; empty: boolean }) {
  const previous = previousWindow(window);
  if (!window.after && !next) return null;
  return <nav aria-label="Pagination" className="catalogue-pages">
    {window.after && <a className="site-nav catalogue-first" href={windowPath({ ...window, after: undefined })}>
      {empty ? "Revenir aux premières annonces" : "Premières annonces"}
    </a>}
    {previous && <a className="aw-button aw-button--secondary" rel="prev" href={windowPath(previous)}>Page précédente</a>}
    {next && <a className="aw-button aw-button--secondary" rel="next" href={windowPath(nextWindow(window, next))}>Page suivante</a>}
  </nav>;
}

async function Publications({ window, search }: { window: PageWindow; search: string }) {
  let page: Awaited<ReturnType<typeof fetchList>>;
  try { page = await fetchList(window); } catch {
    return <Banner tone="warning"><RestoreResultFocus /><p>Le catalogue est momentanément indisponible.</p><a className="site-nav" href={windowPath(window)}>Réessayer</a></Banner>;
  }
  const sequence = page.items.map(item => item.id).join(",");
  const active = activeCriteria(window);
  const noFilters = windowPath({ source: window.source, html: window.html, q: window.q, limit: window.limit, sort: window.sort });
  const sharePath = memberSearchPath(window);
  const filtered = Boolean(window.q || active.length);
  const results = <ul id="catalogue-results" data-catalog-dataset={page.dataset} aria-label={window.source ? "Annonces Le Parking" : "Annonces Leboncoin"} className="catalogue-list">{page.items.map(item => <li key={item.id}>
        <ListingCard id={item.id} search={search} sequence={sequence} photos={item.photos} label={item.label}>
          <span className="catalogue-card-copy">
            <strong>{item.label}</strong>
            <span className="catalogue-meta">{[item.year, item.km !== null ? formatKm(item.km) : null, item.features.fuel, item.features.gearbox].filter(v => v != null).join(" · ")}</span>
            {item.parking?.location && <span className="catalogue-meta">{item.parking.location}</span>}
            <span className="catalogue-card-bottom">
              <span className={item.price === null ? "catalogue-price catalogue-price-unknown" : "catalogue-price"}>{formatPrice(item)}</span>
              <span aria-hidden="true">↗</span>
            </span>
          </span>
        </ListingCard>
        <ParkingLink title={item.label} url={item.parking?.detailUrl} />
        {window.source && page.items.length > 1 && <DirectChoice id={item.id} label={item.label} />}
        <FavoriteButton id={item.id} label={item.label} />
      </li>)}</ul>;
  return <>
    <RestoreResultFocus />
    <div className="catalogue-tools">
      <form action="/catalogue" method="get" role="search" aria-label="Rechercher une annonce" className="catalogue-search">
        <div className="catalogue-query">
          <SearchIcon />
          <label className="catalogue-sr-only" htmlFor="catalogue-recherche">Marque, modèle, année ou numéro d’annonce</label>
          <input id="catalogue-recherche" name="q" type="search" placeholder="Marque, modèle, année…"
            defaultValue={window.q ?? ""} maxLength={maxQueryLength} />
        </div>
        {window.source && <input type="hidden" name="source" value={window.source} />}
        {window.html && <input type="hidden" name="html" value="1" />}
        {window.sort && <input type="hidden" name="sort" value={window.sort} />}
        {window.limit !== 20 && <input type="hidden" name="limit" value={window.limit} />}
        {active.map(({ key, value }) => <input key={key + String(value)} type="hidden" name={key} value={value} />)}
        <Button type="submit">Rechercher</Button>
      </form>
      <FilterPanel criteria={window} brands={page.brands} modelsByBrand={page.modelsByBrand}
        countries={page.countries} filterOptions={page.filterOptions} active={active.length} />
    </div>
    {filtered && <nav className="catalogue-applied" aria-label="Critères appliqués">
      {window.q && <a href={windowPath({ ...window, q: undefined, after: undefined })} aria-label="Effacer la recherche">
        « {window.q} » <CloseIcon />
      </a>}
      {active.map(({key,label,value}) => <a key={key + String(value)} aria-label={"Retirer le filtre " + label}
        href={windowPath({ ...window, [key]: key === "pays" ? window.pays?.filter(code => code !== value) : undefined, ...(key === "brand" ? { model: undefined } : {}), after: undefined })}>{label}<CloseIcon /></a>)}
      {active.length > 0 && <a className="catalogue-clear" href={noFilters}>Effacer les filtres</a>}
    </nav>}
    <SearchShare key={sharePath} path={sharePath} />
    {page.items.length > 0 ? <>
      <div className="catalogue-list-heading">
        <h2>{filtered ? "Résultats de recherche" : "Toutes les annonces"}</h2>
        <span>{page.items.length} {page.items.length === 1 ? "annonce affichée" : "annonces affichées"}</span>
        <SortResults criteria={window} />
      </div>
      {window.source && page.items.length > 1
        ? <DirectComparison key={search + ":" + sequence}>{results}</DirectComparison>
        : results}
      <Pagination window={window} next={page.next} empty={false} />
    </> : <section className="catalogue-empty" data-catalog-dataset={page.dataset}>
      <h2>{window.after ? "Fin des résultats" : filtered ? "Aucune annonce pour cette recherche" : "Aucune annonce disponible"}</h2>
      {window.after ? <Pagination window={window} next={null} empty />
        : filtered ? <a className="site-nav" href={windowPath({ source: window.source, html: window.html, limit: window.limit, sort: window.sort })}>Voir toutes les annonces</a>
        : <a className="site-nav" href={windowPath(window)}>Actualiser le catalogue</a>}
      {filtered && !window.after && listingCopilotEnabled() && <p>Vous avez trouvé une annonce ailleurs ? <AnalyserLink /></p>}
    </section>}
  </>;
}

async function SourceLink({ parking }: { parking: boolean }) {
  if (!parking && !await parkingPresent().catch(() => false)) return null;
  return <a className="site-nav" href={parking ? "/catalogue" : "/catalogue?source=leparking"}>
        {parking ? "Consulter Leboncoin" : "Consulter Le Parking"}
      </a>;
}

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!privateCatalogEnabled()) notFound();
  const criteria = await searchParams;
  const canonical = countryRedirect("/catalogue", criteria);
  if (canonical) permanentRedirect(canonical);
  const showLeboncoin = leboncoinCatalogueEnabled();
  if (!showLeboncoin && criteria.source !== undefined && criteria.source !== "leparking") redirect("/catalogue");
  if (!showLeboncoin && criteria.after !== undefined &&
      (typeof criteria.after !== "string" || !/lp-[A-Z0-9]{8}$/.test(criteria.after))) redirect("/catalogue");
  const window = pageWindow(showLeboncoin ? criteria : { ...criteria, source: "leparking" });
  if (!window) notFound();
  return <>
    <header className="catalogue-intro">
      <h1>Annonces automobiles</h1>
      <p>Source des annonces · {window.source ? "Le Parking" : "Leboncoin"}</p>
      {listingCopilotEnabled() && <AnalyserLink />}
      {showLeboncoin && <Suspense fallback={null}><SourceLink parking={Boolean(window.source)} /></Suspense>}
    </header>
    <FavoriteNotice />
    {window.html ? <Publications window={window} search={resultSearch(criteria)} /> : <Suspense fallback={<div role="status" className="catalogue-loading">
      <noscript><a className="site-nav" href={windowPath({ ...window, html: 1 })}>Afficher les annonces sans JavaScript</a></noscript>
      <span className="catalogue-sr-only">Chargement des annonces…</span>
      <Skeleton className="catalogue-loading-tools" />
      <div className="catalogue-list" aria-hidden="true">
        <Skeleton className="catalogue-skeleton" /><Skeleton className="catalogue-skeleton" /><Skeleton className="catalogue-skeleton" />
      </div>
    </div>}>
      <Publications window={window} search={resultSearch(criteria)} />
    </Suspense>}
  </>;
}
