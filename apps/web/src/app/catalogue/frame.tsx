import type { ReactNode } from "react";
import { ProductWordmark } from "../product-wordmark";
import { MemberProvider } from "./member-library";
import { FavoriteProvider } from "./favorites";
import { CatalogueNav } from "./navigation";

export function CatalogueFrame({ parkingOnly, member, scope, children }: { parkingOnly: boolean; member: boolean; scope: string | null; children: ReactNode }) {
  const frame = <>
    <a href="#catalogue" className="site-skip">Aller au contenu</a>
    <header className="site-container site-header catalogue-width" data-aw-default-theme="dark">
      <ProductWordmark />
      <CatalogueNav parkingOnly={parkingOnly} key={scope} scope={scope} />
    </header>
    <main id="catalogue" tabIndex={-1} className="site-container catalogue-width catalogue-main"><FavoriteProvider parkingOnly={parkingOnly} key={scope} scope={scope} member={member}>{children}</FavoriteProvider></main>
    <footer className="site-container catalogue-width">
      <nav className="site-tools" aria-label="Outils">
        <a className="site-nav" href="/carte-grise">Carte grise</a>
        <a className="site-nav" href="/historique-vehicule">Historique du véhicule</a>
        <a className="site-nav" href="/importation">Dossier d’importation</a>
      </nav>
    </footer>
  </>;
  return member ? <MemberProvider key={scope} scope={scope}>{frame}</MemberProvider> : frame;
}
