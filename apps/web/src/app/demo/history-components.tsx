import { memo, useLayoutEffect, useRef, useState } from "react";
import { Banner, Button, Field } from "@auto-world/design-system/primitives";
import type { DemoEvidence, DemoResultV2, DemoSearchResponseV2 } from "@auto-world/demo-search-contract";
import {
  formatExactNumber,
  formatObservationConfidence,
  formatObservationTimestamp,
  formatObservedPrice,
  observationHistory,
} from "../../demo/observation-history";

import styles from "./history-period.module.css";

export function DetailSnapshot({ response, online }: { readonly response: DemoSearchResponseV2; readonly online: boolean }) {
  return (
    <div className="demo-detail-snapshot">
      <p>Données arrêtées au <time dateTime={response.dataAsOf}>{formatObservationTimestamp(response.dataAsOf)}</time>.</p>
      <p>Valeurs disponibles à cet instant pour cette publication, sans actualisation automatique.</p>
      {response.state === "partial" ? <Banner role="note" tone="warning">Cette lecture est partielle : certaines données peuvent manquer.</Banner> : null}
      {response.state === "stale" ? <Banner role="note" tone="warning">Ces données de démonstration sont anciennes. Elles correspondent à l’instant indiqué.</Banner> : null}
      {!online ? <Banner role="note" tone="warning">Vous êtes hors connexion. Les données déjà chargées restent consultables.</Banner> : null}
    </div>
  );
}

const ObservationValue = memo(function ObservationValue({ evidence }: { readonly evidence: DemoEvidence }) {
  const value = evidence.field === "price"
    ? formatObservedPrice(evidence.value, "code")
    : `${formatExactNumber(evidence.value.amount)} ${evidence.value.unit}`;
  return (
    <div className="demo-history-row">
      <strong data-observation-value>{value}</strong>
      <span>Observé le <time dateTime={evidence.observedAt}>{formatObservationTimestamp(evidence.observedAt)}</time></span>
      <span>Confiance de l’observation : {formatObservationConfidence(evidence.confidenceBps)}</span>
    </div>
  );
});

const HISTORY_GROUP_SIZE = 8;

function RetainedObservations({ observations, name }: {
  readonly observations: readonly DemoEvidence[];
  readonly name: string;
}) {
  const [limit, setLimit] = useState(HISTORY_GROUP_SIZE);
  const list = useRef<HTMLOListElement>(null);
  const nextFocus = useRef<number | null>(null);
  const visibleCount = Math.min(limit, observations.length);
  const remaining = observations.length - visibleCount;

  useLayoutEffect(() => {
    if (nextFocus.current === null) return;
    const firstNewRow = list.current?.children.item(nextFocus.current);
    if (firstNewRow instanceof HTMLElement) firstNewRow.focus();
    nextFocus.current = null;
  }, [limit]);

  function revealGroup() {
    nextFocus.current = visibleCount;
    setLimit(visibleCount + HISTORY_GROUP_SIZE);
  }

  return (
    <>
      <ol ref={list} className="demo-history-list" role="list" aria-label={`Autres observations de ${name}`}>
        {observations.slice(0, visibleCount).map((evidence) => (
          <li key={evidence.evidenceId} tabIndex={-1}>
            <p className="demo-history-label">Observation conservée</p>
            <ObservationValue evidence={evidence} />
          </li>
        ))}
      </ol>
      {observations.length > HISTORY_GROUP_SIZE ? (
        <div className="demo-history-progress">
          <p>{visibleCount} observations sur {observations.length}</p>
          {remaining > 0 ? (
            <Button variant="secondary" onClick={revealGroup}>
              {remaining === 1 ? "Afficher la dernière observation" : `Afficher les ${Math.min(remaining, HISTORY_GROUP_SIZE)} suivantes`}
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

// The V2 parser accepts only fixed-width UTC timestamps (YYYY-MM-DDTHH:mm:ss.sssZ).
function calendarLabel(day: string) {
  return day.split("-").reverse().join("/");
}

function HistoryPeriod({ observations, name, field }: {
  readonly observations: readonly DemoEvidence[];
  readonly name: string;
  readonly field: "price" | "mileage";
}) {
  const [period, setPeriod] = useState({ start: "", end: "" });
  const [error, setError] = useState<{ bound: "start" | "end"; message: string } | null>(null);
  const active = Boolean(period.start || period.end);
  const matches = active ? observations.filter(({ observedAt }) => {
    const day = observedAt.slice(0, 10);
    return (!period.start || day >= period.start) && (!period.end || day <= period.end);
  }) : observations;
  const bounds = [
    period.start && `${period.end ? "du" : "à partir du"} ${calendarLabel(period.start)}`,
    period.end && `${period.start ? "au" : "jusqu’au"} ${calendarLabel(period.end)}`,
  ].filter(Boolean).join(" ");

  return (
    <>
      <form noValidate className={styles.form} aria-label={`Filtrer l’historique du ${name}`}
        onChange={() => setError(null)}
        onReset={() => {
          setError(null);
          setPeriod({ start: "", end: "" });
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const startInput = form.elements.namedItem("start") as HTMLInputElement;
          const endInput = form.elements.namedItem("end") as HTMLInputElement;
          for (const input of [startInput, endInput]) {
            if (!input.validity.valid) {
              setError({ bound: input === startInput ? "start" : "end", message: "Saisissez une date complète entre 0001 et 9999." });
              input.focus();
              return;
            }
          }
          const start = startInput.value;
          const end = endInput.value;
          if (start && end && start > end) {
            setError({ bound: "end", message: "Choisissez une fin égale ou postérieure au début." });
            endInput.focus();
            return;
          }
          setError(null);
          setPeriod({ start, end });
        }}>
        <p className="demo-history-note">Période facultative · dates incluses, en UTC</p>
        <div className={styles.dates}>
          <Field id={`history-${field}-start`} type="date" max="9999-12-31" name="start" label="Date de début"
            error={error?.bound === "start" ? error.message : undefined} />
          <Field id={`history-${field}-end`} type="date" max="9999-12-31" name="end" label="Date de fin"
            error={error?.bound === "end" ? error.message : undefined} />
        </div>
        <div className={styles.actions}>
          <Button type="submit">Appliquer</Button>
          <Button type="reset" variant="secondary">Effacer</Button>
        </div>
      </form>
      <p role="status" className="demo-history-note">{active ? (
        matches.length === 0 ? `Aucune observation ${bounds}.` :
          `${matches.length} observation${matches.length === 1 ? "" : "s"} ${bounds}.`
      ) : "Toutes les dates"}</p>
      {matches.length > 0 && (
        <RetainedObservations key={`${period.start}/${period.end}`} observations={matches} name={name} />
      )}
    </>
  );
}

function FieldHistory({ result, field }: { readonly result: DemoResultV2; readonly field: "price" | "mileage" }) {
  const history = observationHistory(result, field);
  const name = field === "price" ? "prix" : "kilométrage";
  return (
    <section className="demo-history-field" data-history-field={field} aria-labelledby={`demo-history-${field}-title`}>
      <h3 id={`demo-history-${field}-title`}>{field === "price" ? "Prix observé" : "Kilométrage observé"}</h3>
      {history.selected ? (
        <div className="demo-history-selected">
          <p className="demo-history-label">Observation affichée</p>
          <ObservationValue evidence={history.selected} />
        </div>
      ) : <p className="demo-history-note">{field === "price" ? "Prix non disponible. Aucune observation de prix n’est disponible pour cette publication." : "Kilométrage non disponible. Aucune observation de kilométrage n’est disponible pour cette publication."}</p>}
      {history.multipleRepresentations ? <p className="demo-history-note">{field === "price" ? "Plusieurs devises figurent dans cet historique. Les montants sont affichés sans conversion." : "Plusieurs unités figurent dans cet historique. Les distances sont affichées sans conversion."}</p> : null}
      {history.sameInstant ? <p className="demo-history-note">Plusieurs observations portent le même instant (date et heure). Elles restent distinctes ; « Observation affichée » indique celle retenue dans cette réponse.</p> : null}
      {history.other.length > 0 ? (
        <details className="demo-history-disclosure" data-history-disclosure={field}>
          <summary>Historique du {name} <span>({history.other.length} {history.other.length === 1 ? "autre observation" : "autres observations"})</span></summary>
          <HistoryPeriod observations={history.other} name={name} field={field} />
        </details>
      ) : null}
    </section>
  );
}

export function ObservationHistory({ result }: { readonly result: DemoResultV2 }) {
  return (
    <>
      <div className="demo-section-heading">
        <h2 id="evidence-title">Historique des observations</h2>
        <p>Prix et kilométrage de cette publication synthétique. Chaque observation conserve sa date et son niveau de confiance ; cet historique n’est pas un rapport véhicule.</p>
      </div>
      <div key={result.listingId} className="demo-history-fields">
        <FieldHistory result={result} field="price" />
        <FieldHistory result={result} field="mileage" />
      </div>
    </>
  );
}
