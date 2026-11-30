"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@auto-world/design-system";
import { sessionMatches } from "../../catalogue/session-receipt";
import { useFavorites } from "./favorites";
import { Comparison } from "./favoris/comparison";
import "./direct-comparison.css";

type Selection = { ids: string[]; ready: boolean; pending: boolean; toggle: (id: string) => void };
const subscribe = () => () => {};
const hydrated = () => true;
const server = () => false;
const Context = createContext<Selection | null>(null);

// The result tree stays mounted so filters, photo positions and focus survive an
// inline comparison. Only IDs live here; compared facts always come from POST.
export function DirectComparison({ children, tools }: { children: ReactNode; tools: ReactNode }) {
  const { scope } = useFavorites();
  const ready = useSyncExternalStore(subscribe, hydrated, server);
  const [ids, setIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<string[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const surface = useRef<HTMLDivElement>(null);
  const [discarded, setDiscarded] = useState(false);
  const trigger = useRef<HTMLDivElement>(null);
  const position = useRef<number | null>(null);
  const invalidated = useRef(false);
  const epoch = useRef({ value: 0 });
  const busy = useRef(false);
  const invalidate = useCallback(() => { invalidated.current = true; setDiscarded(true); }, []);
  useEffect(() => {
    const generation = epoch.current;
    let suspended = false;
    function visibility() {
      if (document.hidden) {
        if (surface.current) surface.current.hidden = true;
        generation.value++;
        suspended = true;
        // Never restore cached rows or a selection after a hidden interval.
        document.documentElement.style.visibility = "hidden";
      } else if (suspended) window.location.reload();
    }
    document.addEventListener("visibilitychange", visibility);
    return () => { generation.value++; document.removeEventListener("visibilitychange", visibility); };
  }, []);
  useLayoutEffect(() => {
    if (!comparison && position.current !== null) {
      trigger.current?.querySelector("button")?.focus({ preventScroll: true });
      window.scrollTo({ top: position.current, behavior: "instant" });
      position.current = null;
    }
  }, [comparison]);
  async function admitted(action: () => void) {
    if (!scope || busy.current || document.hidden) return;
    busy.current = true;
    setPending(true);
    setError("");
    const generation = epoch.current.value;
    try {
      if (!await sessionMatches(scope)) {
        document.documentElement.style.visibility = "hidden";
        window.location.reload();
        return;
      }
      if (generation === epoch.current.value && !document.hidden) action();
    } catch { setError("Sélection indisponible. Vérifiez votre connexion, puis réessayez."); }
    finally { busy.current = false; setPending(false); }
  }
  function toggle(id: string) {
    if (!scope || !ready || busy.current || document.hidden) return;
    setIds(current => current.includes(id) ? current.filter(value => value !== id)
      : current.length < 3 ? [...current, id] : current);
  }
  function back() {
    if (invalidated.current) { window.location.reload(); return; }
    void admitted(() => setComparison(null));
  }
  return <Context.Provider value={{ ids, ready: ready && Boolean(scope), pending, toggle }}>
    <div ref={surface}>
    {!discarded && <div hidden={Boolean(comparison)}>
      {tools}
      <section className="direct-selection" aria-label="Sélection pour comparer">
        <p id="direct-selection-help">Choisissez 2 ou 3 offres. La sélection reste sur cette page, sans ajout aux favoris.</p>
        <div ref={trigger} className="direct-selection-actions">
          <span role="status">{ids.length} sur 3{ids.length < 2 ? " · Deux offres minimum" : ids.length === 3 ? " · Retirez une offre pour la remplacer" : ""}</span>
          <Button disabled={!ready || !scope || pending || ids.length < 2} onClick={() => {
            position.current = window.scrollY;
            invalidated.current = false;
            setComparison([...ids]);
          }}>Comparer les offres</Button>
          <Button variant="secondary" disabled={!ids.length || pending} onClick={() => setIds([])}>Vider la sélection</Button>
        </div>
        {!scope && <p role="status">Comparaison indisponible pour cette session.</p>}
        <p className="direct-requires-scripts">Activez JavaScript pour sélectionner et comparer des offres.</p>
        {error && <p role="alert">{error}</p>}
      </section>
      {children}
    </div>}
    {comparison && scope && <Comparison ids={comparison} scope={scope} favoritesHref="/catalogue/favoris"
      onBack={back} onInvalidated={invalidate} />}
    {comparison && error && <p role="alert">{error}</p>}
    </div>
  </Context.Provider>;
}

export function DirectComparisonChoice({ id, label }: { id: string; label: string }) {
  const selection = useContext(Context);
  if (!selection) return null;
  const checked = selection.ids.includes(id);
  return <label className="catalogue-check-filter direct-choice"><input type="checkbox" checked={checked}
    aria-label={`Comparer · ${label} · N° ${id}`} aria-describedby="direct-selection-help"
    disabled={!selection.ready || selection.pending || (selection.ids.length >= 3 && !checked)}
    onChange={() => selection.toggle(id)} />Comparer</label>;
}
