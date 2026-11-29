"use client";

import { useEffect, type MouseEvent } from "react";
import { demoPath } from "../../../demo/demo-path";

const listingMarker = "#depuis-annonce";
// The Pages Router replaces history.state during hydration, including on reload.
const restoredListingTab = typeof window !== "undefined" && window.history.state?.awReportFromListing === true;

function isListingTabClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey
    && window.history.length === 1
    && (window.history.state?.awReportFromListing === true || window.location.hash === listingMarker);
}

export function SkipToReport() {
  return (
    <a className="site-skip" href="#rapport" onClick={(event) => {
      if (!isListingTabClick(event)) return;
      // A native fragment jump would add a history entry to the dedicated reader tab.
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
      window.location.replace(href + listingMarker);
    }}>
      Consulter l’exemple {provider}
    </a>
  );
}

export function RetryReport() {
  return <a className="aw-button site-search-link" href="" onClick={event => {
    if (!isListingTabClick(event)) return;
    event.preventDefault();
    window.location.reload();
  }}>Réessayer</a>;
}

export function ReturnToListing({ listingId }: { readonly listingId: string }) {
  useEffect(() => {
    if (!restoredListingTab && window.location.hash !== listingMarker) return;
    // Keep the return behavior with this history entry when someone copies the address.
    const state = { ...window.history.state, awReportFromListing: window.history.length === 1 };
    window.history.replaceState(state, "", window.location.pathname + window.location.search);
  }, []);

  return (
    <a className="site-nav" href={demoPath(`/demo#detail/${listingId}`)} onClick={(event) => {
      if (isListingTabClick(event)) window.close();
    }}>
      Retour à l’annonce
    </a>
  );
}
