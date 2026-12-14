"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Banner, Button } from "@auto-world/design-system";
import { isState, type Command, type MemberState } from "../../catalogue/member-library";

const unavailable = "Bibliothèque indisponible. Vérifiez votre connexion puis réessayez.";
const conflict = "La sélection a changé ou sa limite est atteinte. Vérifiez la collection actualisée.";
type Snapshot = { state: MemberState | null; pending: boolean; message: string; resumeFailed: boolean };
type Failure = "session" | "network" | "busy" | "conflict";
const messages: Record<Failure, string> = { session: "Votre session a changé.", network: unavailable,
  busy: "Bibliothèque occupée. Réessayez.", conflict };
const initial: Snapshot = { state: null, pending: true, message: "", resumeFailed: false };

function createLibrary(scope: string | null) {
  let snapshot = initial;
  let generation = 0;
  let suspended = false;
  let writing = false;
  let resumeFailed = false;
  let controller: AbortController | undefined;
  const listeners = new Set<() => void>();
  function publish(state: MemberState | null, pending: boolean, message = "") {
    snapshot = { state, pending, message, resumeFailed };
    listeners.forEach(listener => listener());
  }
  function invalidate() {
    resumeFailed = false;
    generation++;
    controller?.abort();
    writing = false;
    suspended = true;
    document.documentElement.style.visibility = "hidden";
    publish(null, true);
  }
  async function request(command?: Command, notice = "", expected?: number): Promise<Failure | null> {
    if (writing || suspended || document.hidden || !scope) return "busy";
    const before = snapshot.state;
    if (command && (!before || snapshot.pending)) return "busy";
    if (command && expected !== before?.revision) return "conflict";
    const epoch = ++generation;
    controller?.abort();
    controller = new AbortController();
    writing = Boolean(command);
    // A dialog refresh keeps the admitted page mounted. Session boundaries clear it via invalidate().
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
      if (epoch !== generation) return "busy";
      if (result.status === 401 || result.status === 403) {
        invalidate();
        window.location.reload();
        return "session";
      }
      if (!result.ok) throw new Error(result.status === 409 ? "conflict" : result.status === 503 || result.status === 429 ? "busy" : "network");
      const data: unknown = await result.json();
      if (epoch !== generation) return "busy";
      if (!isState(data)) throw new Error(unavailable);
      publish(data, false, notice);
      return null;
    } catch (error) {
      if (epoch !== generation) return "busy";
      const reason: Failure = error instanceof Error && (error.message === "conflict" || error.message === "busy") ? error.message : "network";
      publish(null, true, messages[reason]);
      writing = false;
      if (command) {
        const notice = reason === "conflict" ? conflict : "Modification non confirmée. Votre collection a été relue.";
        const readError = await request(undefined, notice);
        return readError ?? reason;
      }
      publish(null, false, messages[reason]);
      return reason;
    } finally {
      if (epoch === generation) writing = false;
    }
  }
  function mount() {
    let active = true;
    let windowBlurred = false;
    async function resume() {
      if ((!suspended && (!resumeFailed || snapshot.pending)) || document.hidden || windowBlurred) return;
      suspended = false;
      const read = request();
      const epoch = generation;
      const error = await read;
      if (!active || suspended || document.hidden || windowBlurred || epoch !== generation || error === "session") return;
      const retryFocused = document.activeElement?.closest(".member-recovery");
      resumeFailed = Boolean(error);
      publish(snapshot.state, false, error ? unavailable : "");
      if (error) return;
      // The GET checks the current session scope. Reference readers were
      // unmounted when the collection was cleared and now load admitted facts.
      document.documentElement.style.visibility = "";
      if (retryFocused) document.getElementById("catalogue")?.focus();
    }
    function visibility() { if (document.hidden) invalidate(); else resume(); }
    function blur() { windowBlurred = true; invalidate(); }
    function focus() { windowBlurred = false; void resume(); }
    function show(event: PageTransitionEvent) {
      if (event.persisted) {
        if (document.hasFocus()) windowBlurred = false;
        void resume();
      }
    }
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("aw-private-session") : null;
    if (channel) channel.onmessage = event => {
      if (event.data === "logout") { invalidate(); resume(); }
    };
    window.addEventListener("online", resume);
    window.addEventListener("aw-member-retry", resume);
    window.addEventListener("blur", blur);
    window.addEventListener("pagehide", invalidate);
    window.addEventListener("focus", focus);
    window.addEventListener("pageshow", show);
    document.addEventListener("visibilitychange", visibility);
    if (document.hidden) invalidate();
    else void request();
    return () => {
      active = false;
      generation++;
      controller?.abort();
      channel?.close();
      window.removeEventListener("online", resume);
      window.removeEventListener("aw-member-retry", resume);
      window.removeEventListener("blur", blur);
      window.removeEventListener("pagehide", invalidate);
      window.removeEventListener("focus", focus);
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
  const snapshot = useSyncExternalStore(library.subscribe, library.get, empty);
  return <Context.Provider value={library}>
    {snapshot.resumeFailed && <Banner className="member-recovery" tone="warning" aria-busy={snapshot.pending}>
      <span>{unavailable}</span>
      <Button variant="secondary" aria-disabled={snapshot.pending} onClick={() => {
        if (!snapshot.pending) window.dispatchEvent(new Event("aw-member-retry"));
      }}>Réessayer</Button>
    </Banner>}
    {children}</Context.Provider>;
}
export function useMemberLibrary() {
  const library = useContext(Context);
  const snapshot = useSyncExternalStore(library?.subscribe ?? noop, library?.get ?? empty, empty);
  return library && { ...snapshot, request: async (command?: Command, notice?: string) => {
    const reason = await library.request(command, notice, snapshot.state?.revision);
    return reason && messages[reason];
  }, current: library.get };
}
