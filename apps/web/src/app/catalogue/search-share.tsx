"use client";

import { useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Button, Field } from "@auto-world/design-system/primitives";
import styles from "./search-share.module.css";

const subscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

export function SearchShare({ path }: { path: string }) {
  const hydrated = useSyncExternalStore(subscribe, onClient, onServer);
  const [status, setStatus] = useState<"idle" | "pending" | "copied" | "manual">("idle");
  const [manualUrl, setManualUrl] = useState("");

  const writing = useRef(false);
  async function copy(event: MouseEvent<HTMLButtonElement>) {
    if (writing.current) return;
    writing.current = true;
    const trigger = event.currentTarget;
    trigger.focus({ preventScroll: true });
    const url = new URL(path, window.location.origin).href;
    setStatus("pending");
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      flushSync(() => {
        setManualUrl(url);
        setStatus("manual");
      });
      if (document.activeElement === trigger) document.getElementById("search-share-url")?.focus();
    } finally {
      writing.current = false;
    }
  }

  return <div className={styles.share}>
    {hydrated
      ? <Button variant="secondary" aria-describedby="search-share-access" aria-disabled={status === "pending" || undefined} onClick={copy}>Copier le lien de recherche</Button>
      : <a className="aw-button aw-button--secondary" aria-describedby="search-share-access" href={path}>Lien de recherche</a>}
    <span id="search-share-access">Accès membre requis.</span>
    <noscript>Utilisez le menu du lien pour copier son adresse.</noscript>
    <span role="status">{status === "copied" ? "Lien copié." : status === "manual" ? "Copie automatique indisponible. Le lien est disponible ci-dessous." : status === "pending" ? "Copie en cours…" : ""}</span>
    {status === "manual" && <Field id="search-share-url" label="Lien de recherche" type="url" value={manualUrl}
      readOnly onFocus={event => event.currentTarget.select()} dir="ltr" />}
  </div>;
}
