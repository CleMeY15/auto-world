"use client";

import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Banner, Button, Skeleton } from "@auto-world/design-system";
import { isParkingId, listingReference } from "../../../catalogue/listing-id";
import type { ComparedFavorite } from "../../../catalogue/favorites";
import { MemberLink } from "../member-link";
import { formatKm } from "../format";
import "./comparison.css";

export function useComparisonPosition(surface: RefObject<HTMLDivElement | null>) {
  const resumePosition = useRef<{
    x: number; y: number; active: HTMLElement | null; sourceId?: string;
    regionFocused: boolean; horizontal: number;
  } | null>(null);
  const restorePosition = useCallback((available: boolean) => {
    const saved = resumePosition.current;
    const root = surface.current;
    if (!saved || !root) return;
    resumePosition.current = null;
    if (!available) {
      root.querySelector<HTMLElement>("#favorite-comparison-title")?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }
    const region = root.querySelector<HTMLElement>(".favorite-comparison-scroll");
    const active = saved.active?.isConnected ? saved.active : saved.sourceId
      ? [...root.querySelectorAll<HTMLElement>("[data-comparison-source]")].find(node => node.dataset.comparisonSource === saved.sourceId)
      : saved.regionFocused ? region : null;
    active?.focus({ preventScroll: true });
    if (region) region.scrollLeft = saved.horizontal;
    window.scrollTo({ left: saved.x, top: saved.y, behavior: "instant" });
  }, [surface]);
  const rememberPosition = useCallback(() => {
      if (!resumePosition.current && surface.current) {
        const active = document.activeElement instanceof HTMLElement && surface.current.contains(document.activeElement)
          ? document.activeElement : null;
        const region = surface.current.querySelector<HTMLElement>(".favorite-comparison-scroll");
        resumePosition.current = {
          x: window.scrollX, y: window.scrollY, active, sourceId: active?.dataset.comparisonSource,
          regionFocused: active === region, horizontal: region?.scrollLeft ?? 0,
        };
      }
  }, [surface]);
  return { rememberPosition, restorePosition };
}

const fields = [
  ["Prix de vente", "priceMinor"], ["Année", "year"], ["Kilométrage", "km"], ["Énergie", "fuel"],
] as const;

function publishedValue(item: ComparedFavorite, field: typeof fields[number][1]) {
  if (field === "priceMinor") return item.priceLabel;
  if (field === "km") return item.km === null ? "Non renseigné" : formatKm(item.km);
  return item[field] ?? "Non renseignée";
}

function sourceLabel(id: string) {
  return isParkingId(id) ? "Voir l’annonce d’origine (via Le Parking)" : "Voir sur Leboncoin";
}

function ComparisonTable({ items }: { items: ComparedFavorite[] }) {
  return <table className="favorite-comparison" aria-label="Caractéristiques publiées">
    <thead><tr>{items.map(item => <th scope="col" id={`ad-${item.id}`} key={item.id}>
      {item.label}<small>{listingReference(item.id)}</small></th>)}</tr></thead>
    {fields.map(([label, key]) => {
      const values = items.map(item => item[key]);
      const incomplete = values.includes(null);
      const different = new Set(values.filter(value => value !== null)).size > 1;
      const status = [different ? "Valeurs différentes" : null, incomplete ? "Données incomplètes" : null]
        .filter(Boolean).join(" · ") || "Valeurs identiques";
      return <tbody key={key} data-different={different}>
        <tr><th colSpan={items.length} scope="rowgroup" id={key}><div className="comparison-field-label">{label}<span>{status}</span></div></th></tr>
        <tr>{items.map(item => <td headers={`ad-${item.id} ${key}`} key={item.id}>
          {publishedValue(item, key)}</td>)}</tr>
      </tbody>;
    })}
    <tfoot>
      <tr><th colSpan={items.length} scope="rowgroup" id="comparison-source"><div className="comparison-field-label">Source et date</div></th></tr>
      <tr>{items.map(item => <td key={item.id} headers={`ad-${item.id} comparison-source`}>
      <a href={item.sourceUrl} target="_blank" rel={isParkingId(item.id) ? "noopener noreferrer nofollow" : "noopener noreferrer"} referrerPolicy="no-referrer"
        data-comparison-source={item.id}
        className="favorite-source" aria-label={`${sourceLabel(item.id)} · ${item.label} · ${listingReference(item.id)} (nouvel onglet)`}>{sourceLabel(item.id)}</a>
      <small>{item.dateKind === "file_export" ? "Exportée le " : "Observée le "}
        <time dateTime={item.observedAt}>{new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(item.observedAt))} UTC</time>
      </small>
      </td>)}</tr>
    </tfoot>
  </table>;
}

function AdmittedRows({ ids, scope, direct, onInvalidated, onSettled }: {
  ids: string[]; scope: string; direct: boolean; onInvalidated?: () => void;
  onSettled?: (available: boolean) => void;
}) {
  const [items, setItems] = useState<ComparedFavorite[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [retryable, setRetryable] = useState(false);
  const [hidden, setHidden] = useState(false);
  const presentation = useRef<HTMLDivElement>(null);
  const { rememberPosition, restorePosition } = useComparisonPosition(presentation);
  useLayoutEffect(() => {
    if (!hidden && (items || error)) (onSettled ?? restorePosition)(Boolean(items));
  }, [hidden, items, error, onSettled, restorePosition]);
  useEffect(() => {
    const controller = new AbortController();
    let paused = false;
    function pause() {
      rememberPosition();
      if (presentation.current) presentation.current.hidden = true;
      paused = true;
      controller.abort();
      setHidden(true); setItems(null); setError(""); setRetryable(false);
    }
    function resume() {
      if (paused && !document.hidden) { paused = false; setHidden(false); setAttempt(value => value + 1); }
    }
    const visibility = () => { if (document.hidden) pause(); else resume(); };
    const restore = (event: PageTransitionEvent) => { if (event.persisted) resume(); };
    // Direct comparisons are unmounted by their parent at this same boundary.
    if (!direct) {
      document.addEventListener("visibilitychange", visibility);
      window.addEventListener("blur", pause);
      window.addEventListener("focus", resume);
      window.addEventListener("pagehide", pause);
      window.addEventListener("pageshow", restore);
    }
    async function load() {
      async function read(body: object) {
        const result = await fetch("/catalogue/favoris/lecture", {
          method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope, ...body }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (result.redirected || result.status === 401 || result.status === 403) throw new Error("scope");
        if (result.status === 409) throw new Error("revoked");
        if (!result.ok) throw new Error("unavailable");
        return result.json();
      }
      try {
        const rows = await read({ ids, compare: true });
        if (!Array.isArray(rows) || rows.length !== ids.length || rows.some((row, i) => row?.id !== ids[i])) throw new Error("unavailable");
        // A rotation during the detail reads invalidates the whole comparison.
        const receipt = await read({ ids: [] });
        if (!Array.isArray(receipt) || receipt.length) throw new Error("scope");
        if (!controller.signal.aborted && !document.hidden) setItems(rows);
      } catch (cause) {
        if (controller.signal.aborted) return;
        const reason = cause instanceof Error ? cause.message : "unavailable";
        const invalidated = reason === "scope" || reason === "revoked";
        if (invalidated) onInvalidated?.();
        setRetryable(!invalidated);
        setError(reason === "scope"
          ? `Votre session a changé. Rouvrez ${direct ? "les résultats" : "vos favoris"} pour continuer.`
          : reason === "revoked"
            ? `Une annonce n’est plus disponible. Revenez ${direct ? "aux résultats" : "aux favoris"} pour choisir d’autres annonces.`
            : "La comparaison ne peut pas être chargée. Vérifiez votre connexion, puis réessayez.");
      }
    }
    void load();
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", pause);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", restore);
    };
  }, [ids, scope, direct, onInvalidated, attempt, rememberPosition]);
  return <div ref={presentation} hidden={hidden}>{error ? <Banner tone="warning"><p role="alert">{error}</p>{retryable &&
    <Button variant="secondary" onClick={() => { setError(""); setItems(null); setAttempt(value => value + 1); }}>Réessayer la comparaison</Button>}</Banner>
  : items ? <>
    <div className="catalogue-favorite-actions">
      <MemberLink path={`/catalogue/favoris?comparer=${ids.join(",")}`} subject="la comparaison" />
    </div>
    <div className="favorite-comparison-scroll" role="region" aria-label="Tableau des offres, défilement horizontal si nécessaire" tabIndex={0}><ComparisonTable items={items} /></div>
  </> : <>
    <div className="favorite-comparison-loading" role="status"><p>Vérification des annonces…</p><Skeleton className="catalogue-loading-tools" /></div>
    <div className="favorite-comparison-requires-scripts">
      <p>Activez JavaScript pour afficher le tableau de comparaison.</p>
      <a className="site-nav" href="/catalogue?html=1">Consulter les annonces sans JavaScript</a>
    </div>
  </>}</div>;
}

export function Comparison({ ids, scope, favoritesHref, received = false, onBack, onInvalidated, suspended = false, onSettled }: {
  ids: string[]; scope: string; favoritesHref: string; received?: boolean;
  onBack?: () => void; onInvalidated?: () => void;
  suspended?: boolean;
  onSettled?: (available: boolean) => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const direct = Boolean(onBack);
  useEffect(() => {
    heading.current?.focus({ preventScroll: direct });
    if (direct) window.scrollTo({ top: 0, behavior: "instant" });
  }, [direct]);
  return <section className="favorite-collection" aria-labelledby="favorite-comparison-title">
    <header className="catalogue-intro"><h1 ref={heading} tabIndex={-1} id="favorite-comparison-title">{onBack ? "Comparaison des offres" : received ? "Comparaison reçue" : "Comparaison des favoris"}</h1></header>
    {onBack ? <Button variant="secondary" className="catalogue-back" onClick={onBack}>Retour aux résultats</Button> : <a className="site-nav catalogue-back" href={favoritesHref} onClick={event => {
      if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) setLeaving(true);
    }}>Retour aux favoris</a>}
    {leaving ? <p role="status">Ouverture des favoris…</p> : suspended ? null : <AdmittedRows ids={ids} scope={scope} direct={Boolean(onBack)} onInvalidated={onInvalidated} onSettled={onSettled} />}
  </section>;
}
