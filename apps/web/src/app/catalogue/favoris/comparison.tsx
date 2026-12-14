"use client";

import { ParkingLink } from "../parking-link";
import { listingReference } from "../../../catalogue/listing-id";
import { useEffect, useRef, useState } from "react";
import { Banner, Button, Skeleton } from "@auto-world/design-system";
import type { ComparedFavorite } from "../../../catalogue/favorites";
import { MemberLink } from "../member-link";
import { formatDate, formatKm } from "../format";
import "./comparison.css";

const fields = [
  ["Prix de vente", "priceMinor"], ["Année", "year"], ["Kilométrage", "km"], ["Énergie", "fuel"],
] as const;

function publishedValue(item: ComparedFavorite, field: typeof fields[number][1]) {
  if (field === "priceMinor") return item.priceLabel;
  if (field === "km") return item.km === null ? "Non renseigné" : formatKm(item.km);
  return item[field] ?? "Non renseignée";
}

function ComparisonTable({ items, direct }: { items: ComparedFavorite[]; direct: boolean }) {
  return <table className="favorite-comparison" data-columns={items.length} aria-label="Caractéristiques publiées">
    <thead><tr>{items.map((item, index) => <th scope="col" id={`ad-${item.id}`} key={item.id}>
      {direct && <b aria-hidden="true">{index + 1}</b>}
      {item.label}<small>{listingReference(item.id)}</small>
      {direct ? <>
        <small>{item.dateKind === "file_export" ? "Exportée" : "Observée"} le <time dateTime={item.observedAt}>{formatDate(item.observedAt)}</time></small>
        {item.sourceUrl ? <ParkingLink title={item.label} url={item.sourceUrl} /> : <small>Lien indisponible</small>}
      </> : <ParkingLink title={item.label} url={item.detailUrl} />}
    </th>)}</tr></thead>
    {fields.map(([label, key]) => {
      const values = items.map(item => item[key]);
      const incomplete = values.includes(null);
      const different = new Set(values.filter(value => value !== null)).size > 1;
      const status = [different ? "Valeurs différentes" : null, incomplete ? "Données incomplètes" : null]
        .filter(Boolean).join(" · ") || "Valeurs identiques";
      return <tbody key={key} data-different={different}>
        <tr><th colSpan={items.length} scope="rowgroup" id={key}>{label}<span>{status}</span></th></tr>
        <tr>{items.map((item, index) => <td headers={`ad-${item.id} ${key}`} key={item.id}>
          {direct && <b aria-hidden="true">{index + 1}</b>}{publishedValue(item, key)}</td>)}</tr>
      </tbody>;
    })}
  </table>;
}

export function AdmittedRows({ ids, scope, onInvalid }: {
  ids: string[]; scope: string; onInvalid?: (reason: "scope" | "revoked") => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [items, setItems] = useState<ComparedFavorite[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    function suspend() {
      if (document.hidden) controller.abort();
    }
    document.addEventListener("visibilitychange", suspend);
    async function load() {
      async function read(body: object) {
        const result = await fetch("/catalogue/favoris/lecture", {
          method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope, ...body }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (result.redirected || result.status === 401 || result.status === 403) throw new Error("scope");
        if (result.status === 409) throw new Error("revoked");
        if (!result.ok) throw new Error("unavailable");
        return result.json();
      }
      try {
        const rows = await read({ ids, compare: true });
        if (!Array.isArray(rows) || rows.length !== ids.length || rows.some((row, i) => row?.id !== ids[i])) throw new Error("unavailable");
        // A rotation during the detail reads invalidates the whole comparison.
        const receipt = await read({ ids: [] });
        if (!Array.isArray(receipt) || receipt.length) throw new Error("scope");
        if (!controller.signal.aborted && !document.hidden) setItems(rows);
      } catch (cause) {
        if (controller.signal.aborted) return;
        const reason = cause instanceof Error ? cause.message : "";
        if (onInvalid) {
          if (reason === "scope" || reason === "revoked") onInvalid(reason);
          else setError("Comparaison indisponible. Vérifiez votre connexion, puis réessayez.");
          return;
        }
        setError(reason === "scope"
          ? "Votre session a changé. Rouvrez vos favoris pour continuer."
          : reason === "revoked"
            ? "Une annonce n’est plus disponible. Revenez aux favoris pour choisir d’autres annonces."
            : "La comparaison ne peut pas être chargée. Vérifiez votre connexion, puis rouvrez vos favoris.");
      }
    }
    void load();
    return () => { controller.abort(); document.removeEventListener("visibilitychange", suspend); };
  }, [ids, scope, onInvalid, attempt]);
  if (error) return <Banner tone="warning"><p role="alert">{error}</p>
    {onInvalid && <Button variant="secondary" onClick={() => {
      setError("");
      setAttempt(value => value + 1);
      document.getElementById("direct-title")?.focus();
    }}>Réessayer</Button>}
  </Banner>;
  if (items) return <>
    {!onInvalid && <div className="catalogue-favorite-actions">
      <MemberLink path={`/catalogue/favoris?comparer=${ids.join(",")}`} subject="la comparaison" />
    </div>}
    <ComparisonTable items={items} direct={Boolean(onInvalid)} />
  </>;
  return <>
    <div className="favorite-comparison-loading" role="status"><p>Vérification des annonces…</p><Skeleton className="catalogue-loading-tools" /></div>
    <div className="favorite-comparison-requires-scripts">
      <p>Activez JavaScript pour afficher le tableau de comparaison.</p>
      <a className="site-nav" href="/catalogue?html=1">Consulter les annonces sans JavaScript</a>
    </div>
  </>;
}

export function Comparison({ ids, scope, favoritesHref, received = false }: { ids: string[]; scope: string; favoritesHref: string; received?: boolean }) {
  const [leaving, setLeaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return <section className="favorite-collection" aria-labelledby="favorite-comparison-title">
    <header className="catalogue-intro"><h1 ref={heading} tabIndex={-1} id="favorite-comparison-title">{received ? "Comparaison reçue" : "Comparaison des favoris"}</h1></header>
    <a className="site-nav catalogue-back" href={favoritesHref} onClick={event => {
      if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) setLeaving(true);
    }}>Retour aux favoris</a>
    {leaving ? <p role="status">Ouverture des favoris…</p> : <AdmittedRows ids={ids} scope={scope} />}
  </section>;
}
