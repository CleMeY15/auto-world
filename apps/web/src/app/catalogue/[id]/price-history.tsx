"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Skeleton } from "@auto-world/design-system";
import { historySummary, isPriceHistory, observedPrice, type PriceHistory } from "../../../catalogue/price-history";
import { formatDate } from "../format";
import "./price-history.css";

const observationTime = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris",
});

type Result = PriceHistory | "loading" | "missing" | "unavailable";

async function loadHistory(id: string, signal: AbortSignal): Promise<Result> {
  const query = new URLSearchParams({ facet: "historique", id });
  const response = await fetch("/catalogue/apercu?" + query, {
    cache: "no-store", redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  });
  if (response.status === 404) return "missing";
  if (response.status !== 200) return "unavailable";
  const history: unknown = await response.json();
  return isPriceHistory(history) ? history : "unavailable";
}

export function PriceHistorySection({ id }: { id: string }) {
  const [result, setResult] = useState<Result>("loading");
  const [attempt, setAttempt] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    loadHistory(id, controller.signal).catch(() => "unavailable" as const).then(history => {
      if (!controller.signal.aborted) setResult(history);
    });
    return () => controller.abort();
  }, [id, attempt]);

  return <section className="price-history" aria-labelledby="price-history-title">
    <h2 id="price-history-title" ref={title} tabIndex={-1}>Historique du prix</h2>
    <p role="status" aria-atomic="true">
      {result === "loading" ? "Chargement de l’historique…"
        : result === "missing" ? "Cette annonce n’est plus disponible."
        : result === "unavailable" ? "Historique momentanément indisponible."
        : historySummary(result, formatDate)}
    </p>
    <div className="price-history-action">
      {result === "loading" ? <Skeleton className="price-history-placeholder" />
        : result === "missing" ? <a className="site-nav" href="/catalogue">Retour aux annonces</a>
        : result === "unavailable" ? <Button variant="secondary" onClick={() => {
          title.current?.focus({ preventScroll: true });
          setResult("loading");
          setAttempt(count => count + 1);
        }}>Réessayer</Button>
        : result.points.length === 0 ? null
        : <details>
          <summary>{result.truncated ? "50 derniers relevés" : "Relevés"} AutoFindex</summary>
          {result.truncated && <p>Les changements plus anciens ne sont pas affichés.</p>}
          <ol role="list" aria-label="Prix observés par AutoFindex">
            {result.points.map(point => <li key={point.observed_at}>
              <time dateTime={point.observed_at}>{observationTime.format(new Date(point.observed_at))}</time>
              <strong>{observedPrice(point.price_eur)}</strong>
            </li>)}
          </ol>
        </details>}
    </div>
  </section>;
}
