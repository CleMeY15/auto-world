"use client";

import type { MouseEvent } from "react";

function isListingTabClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey
    && window.location.hash === "#depuis-annonce" && window.history.length === 1;
}

export function SkipToReport() {
  return (
    <a className="site-skip" href="#rapport" onClick={(event) => {
      if (!isListingTabClick(event)) return;
      // Move keyboard focus without replacing the fragment that identifies the listing tab.
      event.preventDefault();
      document.getElementById("rapport")?.focus();
    }}>
      Aller au contenu
    </a>
  );
}

export function OtherReportLink({ href, provider }: { readonly href: string; readonly provider: string }) {
  return (
    <a className="site-nav" href={href} rel="noopener noreferrer" onClick={(event) => {
      if (!isListingTabClick(event)) return;
      event.preventDefault();
      // Keep the dedicated reader tab closable after opening another document.
      window.location.replace(`${href}#depuis-annonce`);
    }}>
      Consulter l’exemple {provider}
    </a>
  );
}

export function ReturnToListing({ listingId }: { readonly listingId: string }) {
  return (
    <a className="site-nav" href={`/demo#detail/${listingId}`} onClick={(event) => {
      if (isListingTabClick(event)) window.close();
    }}>
      Retour à l’annonce
    </a>
  );
}
