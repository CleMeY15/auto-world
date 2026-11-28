"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@auto-world/design-system";
import styles from "./member-link.module.css";

type CopyState = { status: "idle" | "copying" | "copied" } | { status: "manual"; address: string };

export function MemberLink({ id }: { readonly id: string }) {
  const path = `/catalogue/${id}`;
  const [state, setState] = useState<CopyState>({ status: "idle" });
  const field = useRef<HTMLInputElement>(null);
  const { status } = state;

  useEffect(() => {
    if (state.status === "manual") {
      field.current?.focus();
      field.current?.select();
    }
  }, [state]);

  async function copy() {
    if (status === "copying") return;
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
    <Button variant="secondary" className={styles.copy} aria-describedby="member-link-note"
      aria-disabled={status === "copying"} onClick={copy}>Copier le lien membre</Button>
    <noscript><a className="site-nav" href={path}>Lien membre de cette annonce</a> — copiez l’adresse du lien.</noscript>
    <div className={styles.feedback}>
      <p role="status" id="member-link-note">{status === "copied" ? "Lien copié. " : status === "copying" ? "Copie en cours… " : ""}
        {status === "manual" ? "Copiez manuellement l’adresse sélectionnée." : "Connexion membre requise pour ouvrir la fiche."}</p>
      {status === "manual" && <label className={styles.manual}>Lien membre
        <input className="aw-field__control" ref={field} value={state.address} readOnly dir="ltr" onFocus={event => event.currentTarget.select()} />
      </label>}
    </div>
  </>;
}
