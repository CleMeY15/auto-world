"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { readVisibleOfferHistory, type VisibleOfferHistory } from "../../../catalogue/offer-price-history";
import { formatEuroCents } from "../../../catalogue/price";
import { sessionMatches } from "../../../catalogue/session-receipt";
import { useFavorites } from "../favorites";
import "./offer-price-history.css";

const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Paris" });
type State = "loading" | "error" | "offline" | "expired" | "missing" | VisibleOfferHistory;

export function OfferPriceHistory({ id }: { id: string }) {
  const { scope } = useFavorites();
  const details = useRef<HTMLDetailsElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const retry = useRef<() => void>(() => {});
  const [state, setState] = useState<State>("loading");
  const paused = useRef(false);
  useLayoutEffect(() => {
    // Restore visibility only after React commits the replacement contents.
    if (panel.current && !paused.current && !document.hidden) panel.current.hidden = false;
  }, [state]);
  useEffect(() => {
    const section = details.current;
    const content = panel.current;
    if (!section || !content || !scope) return;
    let pending: AbortController | undefined;
    paused.current = document.hidden;
    let expiry: number | undefined;
    let autoRefreshed = false;
    let windowBlurred = false;
    function clear() {
      pending?.abort();
      window.clearTimeout(expiry);
      if (content) content.hidden = true;
      setState("loading");
    }
    function expire(at: number) {
      const remaining = at - performance.now();
      if (remaining <= 0) {
        pending?.abort();
        window.clearTimeout(expiry);
        // A refresh can itself expire before React changes the "expired" state.
        // Hide stale evidence synchronously, but keep the existing retry UI visible.
        if (content) content.hidden = Boolean(content.querySelector("[data-history-evidence]"));
        setState("expired");
        if (!autoRefreshed) {
          autoRefreshed = true;
          void read(true);
        }
      }
      else expiry = window.setTimeout(() => expire(at), Math.min(remaining, 2_000_000_000));
    }
    async function confirmSession(signal: AbortSignal) {
      const matches = await sessionMatches(scope);
      if (signal.aborted || paused.current || windowBlurred || document.hidden || !section?.open) return false;
      if (!matches) {
        document.documentElement.style.visibility = "hidden";
        window.location.reload();
      }
      return matches;
    }
    async function read(afterExpiry = false) {
      if (!afterExpiry) clear();
      if (!content || !section?.open || paused.current || document.hidden) return;
      if (!content.querySelector("[data-history-evidence]")) content.hidden = false;
      if (!navigator.onLine) { setState("offline"); return; }
      const controller = pending = new AbortController();
      const started = performance.now();
      try {
        const response = await fetch("/catalogue/historique/lecture", { method: "POST", cache: "no-store",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scope, id }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
        if (response.status === 409) {
          if (!controller.signal.aborted) setState("missing");
          return;
        }
        if (!response.ok || response.redirected) {
          if (!controller.signal.aborted && (response.status === 401 || response.status === 403 || response.redirected)) {
            await confirmSession(controller.signal);
          }
          throw new Error();
        }
        const payload: unknown = await response.json();
        if (controller.signal.aborted || !await confirmSession(controller.signal)) return;
        if (controller.signal.aborted || document.hidden || !section.open) return;
        const history = readVisibleOfferHistory(payload, id);
        // Charge all request and final-receipt latency against the server lifetime.
        const deadline = started + history.validForMs;
        if (deadline <= performance.now()) { expire(deadline); return; }
        setState(history);
        expire(deadline);
      } catch {
        if (!controller.signal.aborted) setState(navigator.onLine ? afterExpiry ? "expired" : "error" : "offline");
      }
    }
    function pause() { paused.current = true; clear(); }
    function resume() {
      if (!paused.current || document.hidden || windowBlurred) return;
      paused.current = false;
      void read();
    }
    function visibility() { if (document.hidden) pause(); else resume(); }
    function blur() { windowBlurred = true; pause(); }
    function focus() { windowBlurred = false; resume(); }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) {
        if (document.hasFocus()) windowBlurred = false;
        resume();
      }
    }
    function refresh() { autoRefreshed = false; void read(); }
    retry.current = refresh;
    section.addEventListener("toggle", refresh);
    window.addEventListener("blur", blur);
    window.addEventListener("pagehide", pause);
    window.addEventListener("focus", focus);
    window.addEventListener("pageshow", restore);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    document.addEventListener("visibilitychange", visibility);
    if (section.open) refresh();
    return () => {
      pending?.abort();
      window.clearTimeout(expiry);
      section.removeEventListener("toggle", refresh);
      window.removeEventListener("blur", blur);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [scope, id]);
  if (!scope) return null;
  return <details ref={details} className="decision-features offer-history">
    <summary>Historique des prix</summary>
    <div ref={panel} aria-live="polite">
      {state === "loading" && <p className="history-loading">Lecture des enregistrements…</p>}
      {state === "expired" && <p>Ces prix ont expiré.{" "}
        <button type="button" className="site-nav" onClick={() => retry.current()}>Actualiser</button></p>}
      {state === "missing" && <p>Enregistrements indisponibles pour cette offre.</p>}
      {(state === "offline" || state === "error") && <p>{state === "offline" ? "Connexion interrompue." : "Lecture momentanément indisponible."}
        {" "}<button type="button" className="site-nav" onClick={() => retry.current()}>Réessayer</button></p>}
      {typeof state === "object" && !state.primaryPriceVerified && <p role="note">{"Le prix affiché sur cette fiche n'a pas pu être vérifié dans l'historique de la source."}</p>}
      {typeof state === "object" && (state.records.length === 0 ? <p data-history-evidence>Aucun enregistrement disponible.</p> : <>
        <p data-history-evidence>{state.truncated ? "50 enregistrements disponibles les plus récents" : state.records.length === 1
          ? "1 enregistrement disponible" : `${state.records.length} enregistrements disponibles`}</p>
        <ol aria-label="Prix datés, du plus récent au plus ancien">{state.records.map((row, i) =>
          <li key={i}><span>{row.dateKind === "source_capture" ? "Observé le" : "Exporté le"}{" "}
            <time dateTime={row.at}>{date.format(new Date(row.at))}</time></span>
            <strong>{row.cents === null ? "Prix inconnu" : formatEuroCents(BigInt(row.cents))}</strong></li>)}</ol>
      </>)}
    </div>
  </details>;
}
