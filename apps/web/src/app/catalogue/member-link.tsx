"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { Button } from "@auto-world/design-system";
import styles from "./member-link.module.css";

const subscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

type CopyState = { status: "idle" | "copying" | "copied" } | { status: "manual"; address: string };

export function MemberLink({ path, subject }: { path: string; subject: "la fiche" | "la comparaison" }) {
  const ready = useSyncExternalStore(subscribe, onClient, onServer);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const [state, setState] = useState<CopyState>({ status: "idle" });
  const field = useRef<HTMLInputElement>(null);
  const { status } = state;

  useEffect(() => {
    if (state.status === "manual" && document.activeElement === trigger.current) {
      field.current?.focus();
      field.current?.select();
    }
  }, [state]);

  async function copy(event: MouseEvent<HTMLButtonElement>) {
    if (status === "copying") return;
    trigger.current = event.currentTarget;
    trigger.current.focus({ preventScroll: true });
    const url = new URL(path, window.location.origin).href;
    setState({ status: "copying" });
    try {
      await navigator.clipboard.writeText(url);
      setState({ status: "copied" });
    } catch {
      setState({ status: "manual", address: url });
    }
  }

  return <>
    {ready ? <Button variant="secondary" aria-describedby="member-link-note"
      aria-disabled={status === "copying"} onClick={copy}>Copier le lien membre</Button>
      : <a className="aw-button aw-button--secondary" href={path} aria-describedby="member-link-note">{subject === "la fiche" ? "Lien membre de cette annonce" : "Lien membre de cette comparaison"}</a>}
    <div className={styles.feedback}>
      <p role="status" id="member-link-note">{status === "copied" ? "Lien copié. " : status === "copying" ? "Copie en cours… " : ""}
        {status === "manual" ? "Copiez le lien dans le champ ci-dessous." : `Connexion membre requise pour ouvrir ${subject}.`}</p>
      {status === "manual" && <label className={styles.manual}>Lien membre
        <input className="aw-field__control" ref={field} value={state.address} readOnly dir="ltr" onFocus={event => event.currentTarget.select()} />
      </label>}
    </div>
  </>;
}
