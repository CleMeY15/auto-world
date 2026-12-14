"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Banner, Button } from "@auto-world/design-system";
import { listingReference } from "../../catalogue/listing-id";
import { sessionMatches } from "../../catalogue/session-receipt";
import { useFavorites } from "./favorites";
import { useMemberLibrary } from "./member-library";
import { AdmittedRows } from "./favoris/comparison";
import "./direct-comparison.css";

const subscribe = () => () => {};
const Selection = createContext<{
  ids: string[]; ready: boolean; change: (ids: string[]) => void;
} | null>(null);

export function DirectChoice({ id, label }: { id: string; label: string }) {
  const selection = useContext(Selection);
  if (!selection) return null;
  const { ids, ready, change } = selection;
  const checked = ids.includes(id);
  return <label className="catalogue-check-filter direct-choice">
    <input type="checkbox" checked={checked} disabled={!ready || (!checked && ids.length === 3)}
      aria-label={`Comparer · ${label} · ${listingReference(id)}`} aria-describedby="direct-hint"
      onChange={() => change(checked ? ids.filter(value => value !== id) : [...ids, id])} />
    Comparer
  </label>;
}

type Invalid = "scope" | "revoked";

function DirectDialog({ ids, scope, close, invalidate }: {
  ids: string[]; scope: string; close: () => void; invalidate: (reason: Invalid) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    title.current?.focus();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} className="direct-dialog" aria-labelledby="direct-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <header>
      <h2 id="direct-title" ref={title} tabIndex={-1}>Comparaison des annonces</h2>
      <Button variant="secondary" onClick={close}>Retour aux résultats</Button>
    </header>
    <p>Les caractéristiques et les prix publiés restent à vérifier auprès du vendeur.</p>
    <AdmittedRows ids={ids} scope={scope} onInvalid={invalidate} />
  </dialog>;
}

export function DirectComparison({ children }: { children: ReactNode }) {
  const { scope } = useFavorites();
  const member = Boolean(useMemberLibrary());
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [ids, setIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState<Invalid | null>(null);
  const [suspended, setSuspended] = useState(false);
  const origin = useRef<{ button: HTMLButtonElement; y: number } | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const active = ids.length > 0 && !invalid;
  useEffect(() => {
    if (!active || !scope) return;
    // Both catalogue providers hide and revalidate a background tab. Only
    // local mode needs a receipt for a visible window losing focus.
    let epoch = 0;
    let paused = false;
    function close() { setOpen(false); }
    function blur() {
      close();
      if (member) return;
      ++epoch;
      paused = true;
      if (results.current) results.current.style.visibility = "hidden";
      setSuspended(true);
    }
    async function focus() {
      if (!paused || document.hidden) return;
      const current = ++epoch;
      const admitted = await sessionMatches(scope).catch(() => false);
      if (current !== epoch) return;
      if (!admitted) { window.location.reload(); return; }
      paused = false;
      if (results.current) results.current.style.visibility = "";
      setSuspended(false);
    }
    function visibility() {
      if (document.hidden) {
        ++epoch;
        close();
      } else if (document.hasFocus()) void focus();
    }
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    window.addEventListener("pagehide", close);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      ++epoch;
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [active, member, scope]);
  useLayoutEffect(() => {
    if (open || suspended || !origin.current) return;
    const { button, y } = origin.current;
    origin.current = null;
    button.focus({ preventScroll: true });
    window.scrollTo({ top: y, behavior: "instant" });
  }, [open, suspended]);
  // The reader cannot identify the missing offer on a 409. Never reveal the
  // old cards behind the dialog after withdrawal or a refused scope receipt.
  if (invalid) return <Banner tone="warning">
    <p role="alert">{invalid === "scope" ? "Votre session a changé." : "Une annonce n’est plus disponible."}</p>
    <Button onClick={() => window.location.reload()} autoFocus>Actualiser les résultats</Button>
  </Banner>;
  const ready = hydrated && Boolean(scope) && !suspended;
  return <div ref={results} className="direct-results">
    <noscript>Activez JavaScript pour comparer les annonces.</noscript>
    <p id="direct-hint">{scope
      ? "Cochez 2 ou 3 annonces. Votre choix reste sur cette page, sans ajout aux favoris."
      : "Comparaison indisponible pour cette session."}</p>
    <Selection.Provider value={{ ids, ready, change: setIds }}>{children}</Selection.Provider>
    {scope && <div className="direct-actions" data-active={active}>
      <span role="status" aria-atomic="true">{ids.length} sur 3
        <span className="catalogue-sr-only">{ids.length === 1 ? " · Choisissez encore une annonce." :
          ids.length === 3 ? " · Décochez une annonce pour la remplacer." : ""}</span>
      </span>
      <Button variant="secondary" disabled={!active || !ready} onClick={() => {
        setIds([]);
        results.current?.querySelector<HTMLInputElement>(".direct-choice input")?.focus();
      }}>Vider</Button>
      <Button aria-haspopup="dialog" disabled={!ready || ids.length < 2} aria-describedby="direct-hint" onClick={event => {
        origin.current = { button: event.currentTarget, y: window.scrollY };
        setOpen(true);
      }}>Comparer</Button>
    </div>}
    {open && ready && scope &&
      <DirectDialog ids={ids} scope={scope} close={() => setOpen(false)} invalidate={setInvalid} />}
  </div>;
}
