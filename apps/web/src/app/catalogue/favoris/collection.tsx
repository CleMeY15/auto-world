"use client";

import { ParkingLink } from "../parking-link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Banner, Button, Skeleton } from "@auto-world/design-system";
import { favoriteIds, selectionKey, type FavoriteRow } from "../../../catalogue/favorites";
import { listingReference, documentId, isParkingId } from "../../../catalogue/listing-id";
import { isBrandLabel, isModelLabel } from "../../../catalogue/window";
import { sessionMatches } from "../../../catalogue/session-receipt";
import { FavoriteNotice, useFavorites } from "../favorites";
import { useMemberLibrary } from "../member-library";
import { Transfer } from "../member-transfer";
import { Comparison } from "./comparison";

function favoriteHref(id: string, query: string) {
  const criteria = new URLSearchParams(query);
  const parking = isParkingId(id);
  if (criteria.has("source") !== parking) {
    criteria.delete("after");
    criteria.delete("trail");
  }
  if (parking) criteria.set("source", "leparking");
  else {
    criteria.delete("source");
    criteria.delete("pays");
    if (!isBrandLabel(criteria.get("brand"))) criteria.delete("brand");
    if (!criteria.has("brand") || !isModelLabel(criteria.get("model"))) criteria.delete("model");
  }
  criteria.set("depuis", "favoris");
  return `/catalogue/${documentId(id)}?${criteria}`;
}

function Loading() {
  return <div role="status"><p>Chargement des favoris…</p><Skeleton className="catalogue-loading-tools" /></div>;
}

function Entries({ ids, scope, query, onRemove, onCompare }: {
  ids: string[]; scope: string; query: string; onRemove: (id: string) => void; onCompare: (ids: string[]) => void;
}) {
  const { pending } = useFavorites();
  const [selected, setSelected] = useState<string[]>([]);
  const [rows, setRows] = useState<FavoriteRow[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sessionChanged, setSessionChanged] = useState(false);
  useLayoutEffect(() => {
    if (sessionChanged || !rows || !selected.length ||
      !selected.every(id => rows[ids.indexOf(id)]?.status === "available")) return;
    // Preserve an unfinished choice across a document navigation in this tab.
    // Opening our own comparison unmounts Entries before the document is left.
    function rememberSelection() {
      try { sessionStorage.setItem(selectionKey(scope), JSON.stringify(selected)); } catch { /* Keep the choice in the open page. */ }
    }
    window.addEventListener("pagehide", rememberSelection);
    return () => window.removeEventListener("pagehide", rememberSelection);
  }, [scope, ids, rows, selected, sessionChanged]);
  useEffect(() => {
    const controller = new AbortController();
    function suspend() {
      if (document.hidden) controller.abort();
    }
    document.addEventListener("visibilitychange", suspend);
    async function load() {
      try {
        const result = await fetch("/catalogue/favoris/lecture", {
          method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
          body: JSON.stringify({ scope, ids }), signal: controller.signal,
        });
        if (result.redirected || result.status === 401 || result.status === 403) {
          if (!controller.signal.aborted) setSessionChanged(true);
          return;
        }
        if (!result.ok) throw new Error("lookup_failed");
        const items: FavoriteRow[] = await result.json();
        if (!Array.isArray(items) || items.length !== ids.length) throw new Error("lookup_failed");
        if (controller.signal.aborted) return;
        const admitted = await sessionMatches(scope);
        if (controller.signal.aborted) return;
        if (!admitted) { setSessionChanged(true); return; }

        const available = (id: string) => items[ids.indexOf(id)]?.status === "available";
        if (attempt === 0) {
          try {
            const key = selectionKey(scope);
            const raw = sessionStorage.getItem(key);
            if (raw !== null) {
              sessionStorage.removeItem(key);
              // Three quoted 20-digit IDs, two commas and two brackets.
              const saved: unknown = raw.length <= 70 ? JSON.parse(raw) : null;
              if (favoriteIds(saved) && saved.length <= 3) setSelected(saved.filter(available));
            }
          } catch { /* Admission still succeeds with a missing or unreadable draft. */ }
        } else {
          setSelected(current => current.filter(available));
        }
        setRows(items);
      } catch {
        if (!controller.signal.aborted) setRows(ids.map(() => ({ status: "failed" })));
      }
    }
    void load();
    return () => { controller.abort(); document.removeEventListener("visibilitychange", suspend); };
  }, [attempt, ids, scope]);
  if (sessionChanged) return <Banner tone="warning"><p>Votre session a changé. Rouvrez vos favoris pour continuer.</p>
    <a className="site-nav" href={"/catalogue/favoris" + (query ? "?" + query : "")}>Rouvrir les favoris</a></Banner>;
  if (!rows) return <Loading />;
  const canCompare = rows.filter(row => row.status === "available").length >= 2;
  const failed = rows.some(row => row.status === "failed");
  return <>
    {failed && <Banner tone="warning"><p>{rows.every(row => row.status === "failed")
      ? "Vos favoris ne peuvent pas être chargés." : "Certains favoris ne peuvent pas être chargés."} Vérifiez votre connexion ou reconnectez-vous.</p>
      <Button variant="secondary" onClick={() => { setRows(null); setAttempt(value => value + 1); }}>Réessayer</Button></Banner>}
    {canCompare && <div className="favorite-selection">
      <p role="status">Sélectionnez 2 ou 3 annonces · {selected.length} sur 3</p>
      <Button disabled={selected.length < 2 || pending} onClick={() => onCompare(selected)}>Comparer</Button>
    </div>}
    <ul className="catalogue-saved-list" aria-label="Favoris">{rows.map((row, index) => {
      const id = ids[index]!;
      const title = row.status === "available" ? row.label : row.status === "missing" ? "Annonce indisponible" : "Chargement impossible";
      const sameTitle = row.status === "available" && rows.some((other, otherIndex) =>
        otherIndex !== index && other.status === "available" && other.label === row.label);
      const displayTitle = row.status === "available" && (sameTitle || isParkingId(id)) ? `${title} · ${listingReference(id)}` : title;
      return <li key={id}><div>{row.status === "available"
        ? <><a className="site-nav" href={favoriteHref(id, query)}>{displayTitle}</a>
          <ParkingLink title={title} url={row.detailUrl} />
          <p>{[row.year, row.price].filter(Boolean).join(" · ")}</p></>
        : <strong>{title}</strong>}</div>
        <div className="favorite-select-row">
          {row.status === "available" && canCompare &&
            <label className="catalogue-check-filter"><input type="checkbox" checked={selected.includes(id)}
              disabled={pending || (selected.length >= 3 && !selected.includes(id))}
              aria-label={`Comparer · ${title} · ${listingReference(id)}`}
              onChange={event => setSelected(event.target.checked ? [...selected, id] : selected.filter(value => value !== id))} />Comparer</label>}
        <Button variant="secondary" disabled={pending} aria-busy={pending} onClick={() => onRemove(id)} aria-label={`Retirer des favoris · ${displayTitle}`}>Retirer</Button></div></li>;
    })}</ul>
  </>;
}

export function SavedCollection({ query, back }: { query: string; back: string }) {
  const member = useMemberLibrary();
  const { scope, collection, toggle } = useFavorites();
  const [comparison, setComparison] = useState<string[] | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  if (comparison && scope && collection && !collection.error) return <Comparison ids={comparison} scope={scope}
    favoritesHref={"/catalogue/favoris" + (query ? "?" + query : "")} />;
  return <div className="favorite-collection">
    <header className="catalogue-intro"><h1 tabIndex={-1} ref={heading}>Favoris</h1>
      <p>{member ? "Jusqu’à 12 annonces dans votre compte, sans notification." : "Jusqu’à 12 annonces, conservées dans cet onglet pendant votre session."}</p></header>
    <a className="site-nav catalogue-back" href={back}>Retour aux annonces</a>
    <FavoriteNotice />
    {collection?.hasHiddenSource && <p><strong>Annonce indisponible</strong><br />
      Une source de cet onglet est masquée. Sa sélection reste conservée.</p>}
    {member && scope && <Transfer scope={scope} kind="favorites" />}
    {!member && localError && <p role="status">{localError}</p>}
    {scope && (!collection ? <Loading /> : !collection.error && (collection.ids.length
      ? <Entries key={collection.ids.join(",")} onCompare={setComparison} ids={collection.ids} scope={scope} query={query}
        onRemove={async id => {
          const reason = await toggle(id);
          if (!member) setLocalError(reason);
          if (!reason) heading.current?.focus();
        }} />
      : <section className="catalogue-empty"><h2>{collection.hasHiddenSource ? "Aucun favori visible" : "Aucun favori"}</h2><p>Enregistrez une annonce depuis les résultats ou sa fiche.</p></section>))}
  </div>;
}
