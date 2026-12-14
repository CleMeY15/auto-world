"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@auto-world/design-system";
import { useMemberLibrary } from "../member-library";
import { memberSearch } from "../../../catalogue/member-library";
import { Transfer } from "../member-transfer";
import { savedCriteriaLabel } from "../criteria";
import { sessionMatches } from "../../../catalogue/session-receipt";
import {
  appliedSearch, maxNameLength, maxSearches, readSearches, searchPrefix, validName, type SavedSearch,
} from "../../../catalogue/saved-searches";
import "./collection.css";

type Action = { kind: "read"; retry?: boolean } | { kind: "save" | "remove" | "open"; row: SavedSearch };

const subscribeHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function SavedSearches({ scope, parkingOnly }: { parkingOnly: boolean; scope: string | null }) {
  const member = useMemberLibrary();
  const memberEnabled = Boolean(member);
  const ready = useSyncExternalStore(subscribeHydration, clientReady, serverReady);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const recoveryFocus = useRef<"retry" | "editor" | null>(null);
  const epoch = useRef(0);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [localRows, setRows] = useState<SavedSearch[] | null>(null);
  const visibleLocal = parkingOnly ? localRows?.filter(row => new URLSearchParams(row.criteria).get("source") === "leparking") : localRows;
  const rows = member ? member.pending ? null : member.state?.searches ?? null : visibleLocal;
  const [candidate, setCandidate] = useState<SavedSearch | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const element = dialog.current;
    function invalidate() {
      ++epoch.current;
      busy.current = false;
      element?.close();
    }
    function visibility() { if (document.hidden) invalidate(); }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", invalidate);
    if (memberEnabled) window.addEventListener("blur", invalidate);
    return () => {
      invalidate();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", invalidate);
      window.removeEventListener("blur", invalidate);
    };
  }, [memberEnabled]);

  useEffect(() => {
    if (pending || !dialog.current?.open || !recoveryFocus.current) return;
    const target = recoveryFocus.current === "retry"
      ? dialog.current.querySelector<HTMLButtonElement>("[data-retry]")
      : nameField.current ?? heading.current;
    recoveryFocus.current = null;
    target?.focus();
  }, [pending, rows]);

  function currentSearch() {
    if (location.pathname !== "/catalogue") return null;
    const params = new URLSearchParams(location.search);
    if (parkingOnly && !params.has("source")) params.set("source", "leparking");
    return member ? memberSearch(params) : appliedSearch(params, { requireFilter: parkingOnly });
  }

  async function act(action: Action) {
    if (!scope || document.hidden || !dialog.current?.open || busy.current) return;
    const initiator = document.activeElement;
    const stillAtAction = () => document.activeElement === initiator || document.activeElement === document.body;
    const request = ++epoch.current;
    busy.current = true;
    setPending(true);
    setMessage("Vérification de la session…");
    if (member) {
      try {
        if (action.kind === "read") {
          const search = currentSearch();
          setCandidate(search);
          if (!action.retry) setName(search?.name ?? "");
          const error = await member.request();
          if (request === epoch.current && stillAtAction()) {
            recoveryFocus.current = error ? "retry" : action.retry ? "editor" : null;
          }
        } else if (action.kind === "open") {
          const matches = await sessionMatches(scope);
          if (epoch.current !== request || document.hidden || !dialog.current?.open) return;
          if (!matches) { window.location.reload(); return; }
          window.location.assign("/catalogue?" + action.row.criteria);
        } else {
          if (action.kind === "save" && !validName(action.row.name)) {
            setMessage("Saisissez un nom de 1 à 40 caractères."); return;
          }
          await member.request(action.kind === "save" ? { op: "addSearch", ...action.row }
            : { op: "removeSearch", criteria: action.row.criteria },
            action.kind === "save" ? "Recherche enregistrée." : "Recherche retirée.");
          if (request === epoch.current) heading.current?.focus();
        }
        if (request === epoch.current) setMessage("");
      } catch {
        if (request === epoch.current) setMessage("Session impossible à vérifier.");
      } finally {
        if (request === epoch.current) { busy.current = false; setPending(false); }
      }
      return;
    }
    try {
      const matches = await sessionMatches(scope);
      if (request !== epoch.current || document.hidden || !dialog.current?.open) return;
      if (!matches) {
        dialog.current.close();
        window.location.replace("/catalogue");
        return;
      }
    } catch {
      if (request === epoch.current) {
        if (stillAtAction()) recoveryFocus.current = "retry";
        setRows(null);
        setMessage("Session impossible à vérifier. Vérifiez votre connexion puis réessayez.");
      }
      return;
    } finally {
      if (request === epoch.current) { busy.current = false; setPending(false); }
    }

    let current: SavedSearch[];
    const key = searchPrefix + scope;
    try {
      for (const old of Object.keys(sessionStorage)) {
        if (old.startsWith(searchPrefix) && old !== key) sessionStorage.removeItem(old);
      }
      current = readSearches(sessionStorage, scope);
    } catch {
      if (stillAtAction()) recoveryFocus.current = "retry";
      setRows(null);
      setMessage("Impossible de lire les recherches de cet onglet.");
      return;
    }
    setRows(current);
    setMessage("");
    if (action.kind === "read") {
      const search = currentSearch();
      setCandidate(search);
      if (!action.retry || search?.criteria !== candidate?.criteria) setName(search?.name ?? "");
      if (action.retry && stillAtAction()) recoveryFocus.current = "editor";
      return;
    }
    const found = current.some(row => row.criteria === action.row.criteria);
    if (action.kind === "save") {
      if (!validName(action.row.name)) { setMessage("Saisissez un nom de 1 à 40 caractères."); return; }
      if (found) { setMessage("Cette recherche est déjà enregistrée."); return; }
      if (current.length >= maxSearches) { setMessage("Huit recherches enregistrées. Retirez-en une pour continuer."); return; }
    } else if (!found) { setMessage("Cette recherche a déjà été retirée."); return; }
    if (action.kind === "open") {
      window.location.assign("/catalogue?" + action.row.criteria);
      return;
    }
    const next = action.kind === "save" ? [...current, action.row] : current.filter(row => row.criteria !== action.row.criteria);
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch {
      setMessage("Modification impossible. Vérifiez le stockage de cet onglet puis réessayez.");
      return;
    }
    setRows(next);
    setMessage(action.kind === "save" ? "Recherche enregistrée." : "Recherche retirée.");
    heading.current?.focus();
  }

  function open() {
    ++epoch.current;
    recoveryFocus.current = null;
    busy.current = false;
    setRows(null);
    setCandidate(null);
    setName("");
    setPending(false);
    setMessage(scope ? "" : "Recherches indisponibles pour cette session.");
    dialog.current?.showModal();
    void act({ kind: "read" });
  }

  function clearClosedDialog() {
    if (dialog.current?.open) return;
    ++epoch.current;
    recoveryFocus.current = null;
    busy.current = false;
    setRows(null);
    setCandidate(null);
    setName("");
    setMessage("");
    setPending(false);
  }

  const saved = rows?.some(row => row.criteria === candidate?.criteria);
  return <>
    <button type="button" className="catalogue-nav-link saved-search-trigger" aria-haspopup="dialog" disabled={!ready} onClick={open}>Mes recherches</button>
    <dialog className="saved-search-dialog" data-member={memberEnabled || undefined} ref={dialog} onClose={clearClosedDialog} aria-labelledby="saved-search-title">
      <header>
        <h2 id="saved-search-title" tabIndex={-1} ref={heading}>Mes recherches</h2>
        <form method="dialog"><Button variant="secondary" type="submit">Fermer</Button></form>
      </header>
      <p>{member ? "Vos recherches sont conservées dans votre compte, sans notification." : "Vos critères et votre tri restent dans cet onglet pendant la session."}</p>
      {rows && candidate && !saved && <form className="saved-search-form" onSubmit={event => {
        event.preventDefault();
        void act({ kind: "save", row: { ...candidate, name: name.trim() } });
      }}>
        <label htmlFor="saved-search-name">Nom de la recherche appliquée</label>
        <input ref={nameField} id="saved-search-name" type="text" maxLength={maxNameLength} required disabled={pending} value={name}
          onChange={event => setName(event.target.value)} />
        <Button type="submit" disabled={pending || !name.trim()}>Enregistrer la recherche</Button>
      </form>}
      {rows && <section aria-label="Recherches enregistrées">
        {rows.length ? <ul>{rows.map((row, index) => {
          const summary = savedCriteriaLabel(row.criteria);
          const descriptionId = "saved-search-criteria-" + index;
          const duplicateName = rows.some(other => other !== row && other.name === row.name);
          const actionName = duplicateName ? row.name + " · " + summary : row.name;
          return <li key={row.criteria}>
            <strong>{row.name}</strong>
            <span id={descriptionId}>{summary}</span>
            {row.criteria === candidate?.criteria && <span className="saved-search-current">Recherche appliquée</span>}
            <div className="saved-search-actions">
              <Button variant="secondary" disabled={pending} aria-label={"Rouvrir · " + actionName} aria-describedby={duplicateName ? undefined : descriptionId}
                onClick={() => void act({ kind: "open", row })}>Rouvrir</Button>
              <Button variant="secondary" disabled={pending} aria-label={"Retirer · " + actionName} aria-describedby={duplicateName ? undefined : descriptionId}
                onClick={() => void act({ kind: "remove", row })}>Retirer</Button>
            </div>
          </li>;
        })}</ul> : <p>Aucune recherche enregistrée.</p>}
        {!candidate && <p>Appliquez un filtre, un mot-clé ou un tri dans les annonces pour enregistrer une recherche.</p>}
      </section>}
      {member && scope && <Transfer scope={scope} kind="searches" />}
      <p role="status">{message || member?.message}</p>
      {!rows && scope && !pending && <Button variant="secondary" data-retry onClick={() => void act({ kind: "read", retry: true })}>Réessayer</Button>}
    </dialog>
  </>;
}
