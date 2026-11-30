"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { isState, type Command, type MemberState } from "../../catalogue/member-library";

const unavailable = "Bibliothèque indisponible. Vérifiez votre connexion puis réessayez.";
const conflict = "La sélection a changé ou sa limite est atteinte. Vérifiez la collection actualisée.";
type Snapshot = { state: MemberState | null; pending: boolean; message: string };
const initial: Snapshot = { state: null, pending: true, message: "" };

function createLibrary(scope: string | null) {
  let snapshot = initial;
  let generation = 0;
  let suspended = false;
  let writing = false;
  let controller: AbortController | undefined;
  const listeners = new Set<() => void>();
  function publish(state: MemberState | null, pending: boolean, message = "") {
    snapshot = { state, pending, message };
    listeners.forEach(listener => listener());
  }
  function invalidate() {
    generation++;
    controller?.abort();
    suspended = true;
    document.documentElement.style.visibility = "hidden";
    publish(null, true);
  }
  async function request(command?: Command, notice = "", expected?: number): Promise<string | null> {
    if (writing || suspended || document.hidden || !scope) return unavailable;
    const before = snapshot.state;
    if (command && (!before || snapshot.pending)) return unavailable;
    if (command && expected !== before?.revision) return conflict;
    const epoch = ++generation;
    controller?.abort();
    controller = new AbortController();
    writing = Boolean(command);
    publish(before, true);
    try {
      const headers = new Headers({ "X-Aw-Expected-Scope": scope });
      if (command && before) {
        headers.set("Content-Type", "application/json");
        headers.set("X-CSRFToken", before.csrf);
      }
      const result = await fetch("/acces/collection" + (command ? "/modifier" : ""), {
        method: command ? "POST" : "GET", headers, cache: "no-store", credentials: "same-origin",
        redirect: "error", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]),
        body: command && before ? JSON.stringify({ ...command, revision: before.revision }) : undefined,
      });
      if (epoch !== generation) return unavailable;
      if (result.status === 401 || result.status === 403) {
        invalidate();
        window.location.reload();
        return unavailable;
      }
      if (!result.ok) throw new Error(result.status === 409 ? conflict : unavailable);
      const data: unknown = await result.json();
      if (epoch !== generation) return unavailable;
      if (!isState(data)) throw new Error(unavailable);
      publish(data, false, notice);
      return null;
    } catch (error) {
      if (epoch !== generation) return unavailable;
      const reason = error instanceof Error && error.message === conflict ? conflict : unavailable;
      publish(null, true, reason);
      writing = false;
      if (command) {
        const notice = reason === conflict ? conflict : "Modification non confirmée. Votre collection a été relue.";
        const readError = await request(undefined, notice);
        return readError ?? notice;
      }
      publish(null, false, reason);
      return reason;
    } finally {
      if (epoch === generation) writing = false;
    }
  }
  function mount() {
    function resume() {
      if (suspended && !document.hidden) window.location.reload();
    }
    function visibility() { if (document.hidden) invalidate(); else resume(); }
    function show(event: PageTransitionEvent) { if (event.persisted) resume(); }
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("aw-private-session") : null;
    if (channel) channel.onmessage = event => {
      if (event.data === "logout") { invalidate(); resume(); }
    };
    window.addEventListener("blur", invalidate);
    window.addEventListener("pagehide", invalidate);
    window.addEventListener("focus", resume);
    window.addEventListener("pageshow", show);
    document.addEventListener("visibilitychange", visibility);
    if (document.hidden) invalidate();
    else void request();
    return () => {
      generation++;
      controller?.abort();
      channel?.close();
      window.removeEventListener("blur", invalidate);
      window.removeEventListener("pagehide", invalidate);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pageshow", show);
      document.removeEventListener("visibilitychange", visibility);
    };
  }
  return { mount, request, subscribe(listener: () => void) {
    listeners.add(listener); return () => { listeners.delete(listener); };
  }, get: () => snapshot };
}
const Context = createContext<ReturnType<typeof createLibrary> | null>(null);
const noop = () => () => {};
const empty = () => initial;
export function MemberProvider({ scope, children }: { scope: string | null; children: ReactNode }) {
  const [library] = useState(() => createLibrary(scope));
  useEffect(() => library.mount(), [library]);
  return <Context.Provider value={library}>{children}</Context.Provider>;
}
export function useMemberLibrary() {
  const library = useContext(Context);
  const snapshot = useSyncExternalStore(library?.subscribe ?? noop, library?.get ?? empty, empty);
  return library && { ...snapshot, request: (command?: Command, notice?: string) => library.request(command, notice, snapshot.state?.revision), current: library.get };
}
