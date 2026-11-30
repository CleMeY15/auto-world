"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@auto-world/design-system";
import { favoriteIds, favoritesPrefix } from "../../catalogue/favorites";
import { readSearches, searchPrefix, type SavedSearch } from "../../catalogue/saved-searches";
import { useMemberLibrary } from "./member-library";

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

const subscribe = () => () => {};
const serverCount = () => 0;
export function Transfer({ scope, kind }: { scope: string; kind: Kind }) {
  const member = useMemberLibrary();
  const [message, setMessage] = useState("");
  const count = useSyncExternalStore(subscribe, () => {
    if (!member?.state) return 0;
    try { return legacy(kind, scope).length; } catch { return -1; }
  }, serverCount);
  async function transfer() {
    if (!member?.state || member.pending) return;
    const key = (kind === "favorites" ? favoritesPrefix : searchPrefix) + scope;
    try {
      const previous = sessionStorage.getItem(key);
      const [entry, ...rest] = legacy(kind, scope);
      if (!entry) return;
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
      setMessage("Entrée transférée dans votre compte.");
    } catch { setMessage("Transfert impossible. Vérifiez le stockage de cet onglet."); }
  }
  return <>{count > 0 && <Button variant="secondary" disabled={!member?.state || member.pending} onClick={() => void transfer()}>
    Transférer {kind === "favorites" ? "un favori" : "une recherche"} de cet onglet ({count})</Button>}
    {count < 0 && <p>La collection de cet onglet est illisible. Elle a été conservée.</p>}
    {message && <p role="status">{message}</p>}</>;
}
