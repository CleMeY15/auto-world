"use client";

import { isParkingId, listingReference } from "../../catalogue/listing-id";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@auto-world/design-system";
import { favoriteIds, favoritesPrefix } from "../../catalogue/favorites";
import { readSearches, searchPrefix, type SavedSearch } from "../../catalogue/saved-searches";
import { memberSearch } from "../../catalogue/member-library";
import { useMemberLibrary } from "./member-library";
import { savedCriteriaLabel } from "./criteria";

type Kind = "favorites" | "searches";
function legacy(kind: Kind, scope: string): (string | SavedSearch)[] {
  if (kind === "searches") return readSearches(sessionStorage, scope);
  const raw = sessionStorage.getItem(favoritesPrefix + scope);
  if (raw === null) return [];
  if (raw.length <= 320) {
    const ids: unknown = JSON.parse(raw);
    if (favoriteIds(ids)) return ids;
  }
  throw new Error("invalid");
}

const transferEvent = "aw-member-transfer";
function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(transferEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(transferEvent, listener);
  };
}
const serverValue = () => "";
export function Transfer({ scope, kind }: { scope: string; kind: Kind }) {
  const member = useMemberLibrary();
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState("");
  const stored = useSyncExternalStore(subscribe, () => {
    if (!member?.state) return "";
    try { return sessionStorage.getItem((kind === "favorites" ? favoritesPrefix : searchPrefix) + scope) ?? ""; }
    catch { return "unreadable"; }
  }, serverValue);
  let entries: (string | SavedSearch)[] = [];
  let unreadable = false;
  if (stored) {
    try {
      entries = legacy(kind, scope).filter(entry => typeof entry === "string" ? isParkingId(entry)
        : memberSearch(new URLSearchParams(entry.criteria))?.criteria === entry.criteria);
    } catch { unreadable = true; }
  }
  const entryKey = (entry: string | SavedSearch) => typeof entry === "string" ? entry : entry.criteria;
  const choice = entries.find(entry => entryKey(entry) === selected) ?? entries[0];
  async function transfer() {
    if (!member?.state || member.pending) return;
    setMessage("");
    const key = (kind === "favorites" ? favoritesPrefix : searchPrefix) + scope;
    try {
      const previous = sessionStorage.getItem(key);
      const current = legacy(kind, scope);
      const entry = current.find(item => choice && entryKey(item) === entryKey(choice));
      if (!entry) return;
      const rest = current.filter(item => entryKey(item) !== entryKey(entry));
      const exists = typeof entry === "string" ? member.state.favorites.includes(entry)
        : member.state.searches.some(row => row.criteria === entry.criteria && row.name === entry.name);
      // A duplicate also needs fresh server confirmation before deleting the local copy.
      const error = exists ? await member.request() : await member.request(typeof entry === "string"
        ? { op: "addFavorite", id: entry } : { op: "addSearch", ...entry });
      const confirmed = member.current().state;
      const present = typeof entry === "string" ? confirmed?.favorites.includes(entry)
        : confirmed?.searches.some(row => row.criteria === entry.criteria && row.name === entry.name);
      if (error || !present || previous !== sessionStorage.getItem(key)) {
        setMessage(error || "L’entrée existe déjà ou a changé. La copie de cet onglet est conservée.");
        return;
      }
      if (rest.length) sessionStorage.setItem(key, JSON.stringify(rest)); else sessionStorage.removeItem(key);
      window.dispatchEvent(new Event(transferEvent));
      setMessage("Entrée transférée dans votre compte.");
    } catch { setMessage("Transfert impossible. Vérifiez le stockage de cet onglet."); }
  }
  return <>{choice && <div className="saved-search-form member-transfer">
    <fieldset disabled={member?.pending}>
      <legend>{kind === "favorites" ? "Favori de cet onglet à transférer" : "Recherche de cet onglet à transférer"}</legend>
      {entries.map(entry => {
        const key = entryKey(entry);
        const description = typeof entry === "string" ? listingReference(entry)
          : [entry.name, savedCriteriaLabel(entry.criteria)].filter(Boolean).join(" · ");
        if (entries.length === 1) return <span key={key}>{description}</span>;
        return <label className="catalogue-check-filter" key={key}>
          <input type="radio" name={"transfer-" + kind} checked={key === entryKey(choice)}
            onChange={() => { setSelected(key); setMessage(""); }} />
          <span>{description}</span>
        </label>;
      })}
    </fieldset>
    <Button variant="secondary" disabled={!member?.state || member.pending} onClick={() => void transfer()}>
      Transférer {kind === "favorites" ? "un favori" : "une recherche"} de cet onglet ({entries.length})</Button>
    </div>}
    {unreadable && <p>La collection de cet onglet est illisible. Elle a été conservée.</p>}
    {message && <p role="status">{message}</p>}</>;
}
