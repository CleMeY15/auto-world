"use client";

import { usePathname, useSearchParams } from "next/navigation";

import { SavedSearches } from "./saved-searches/collection";

export function CatalogueNav({ scope, parkingOnly }: { parkingOnly: boolean; scope: string | null }) {
  const path = usePathname();
  const criteria = new URLSearchParams(useSearchParams()?.toString());
  criteria.delete("depuis");
  criteria.delete("parcours");
  const suffix = criteria.size && !criteria.has("comparer") ? "?" + criteria : "";
  return <nav className="catalogue-nav" aria-label="Catalogue">
    <a className="catalogue-nav-link" href={"/catalogue" + suffix}
      aria-current={path === "/catalogue" ? "page" : undefined}>Annonces</a>
    <a className="catalogue-nav-link" href={"/catalogue/favoris" + suffix}
      aria-current={path === "/catalogue/favoris" ? "page" : undefined}>Favoris</a>
    <SavedSearches parkingOnly={parkingOnly} scope={scope} />
  </nav>;
}
