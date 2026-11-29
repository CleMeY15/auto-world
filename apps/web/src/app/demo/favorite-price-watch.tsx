import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { DemoResultV2 } from "@auto-world/demo-search-contract";
import { Button, Field } from "@auto-world/design-system/primitives";
import type { FavoritesStore } from "../../demo/favorites";
import { formatObservationTimestamp, formatObservedPrice } from "../../demo/observation-history";
import { editableThreshold, parseWatchThreshold, readWatchPrices, type PriceWatch } from "../../demo/price-watch";
import styles from "./favorite-price-watch.module.css";

type ListingId = DemoResultV2["listingId"];

export function useFavoritePriceWatches(favorites: FavoritesStore) {
  const [watches, setWatches] = useState<ReadonlyMap<ListingId, PriceWatch>>(() => new Map());
  useEffect(() => favorites.subscribe(() => {
    const ids = favorites.getSnapshot().listingIds;
    setWatches((current) => {
      if ([...current.keys()].every((id) => ids.includes(id))) return current;
      return new Map([...current].filter(([id]) => ids.includes(id)));
    });
  }), [favorites]);
  function update(id: ListingId, watch?: PriceWatch) {
    setWatches((current) => {
      const next = new Map(current);
      if (watch && favorites.getSnapshot().listingIds.includes(id)) next.set(id, watch);
      else next.delete(id);
      return next;
    });
  }
  return { watches, update };
}

export function FavoritePriceWatch({ result, readState, watch, onChange, removeButtonId }: {
  readonly removeButtonId: string;
  readonly result: DemoResultV2 | undefined;
  readonly readState: "partial" | "stale" | "complete" | undefined;
  readonly watch: PriceWatch | undefined;
  readonly onChange: (watch?: PriceWatch) => void;
}) {
  const id = useId();
  const details = useRef<HTMLDetailsElement>(null);
  const [error, setError] = useState(false);
  const { latest, crossing } = readWatchPrices(result, watch);
  if (!result && !watch) return null;
  if (!latest && !watch) return result?.availability === "active"
    ? <p className="demo-field-hint">Veille indisponible. Le prix manque ou plusieurs prix se contredisent au même instant.</p> : null;
  const threshold = watch?.threshold;
  const currency = threshold?.currency ?? latest!.value.currency;
  const comparable = latest?.value.currency === currency;
  const formatted = threshold && formatObservedPrice(threshold, "code");
  function closeEditor() {
    setError(false);
    if (details.current) {
      details.current.open = false;
      details.current.querySelector("summary")?.focus();
    }
  }
  function stopWatch() {
    if (latest) closeEditor();
    else document.getElementById(removeButtonId)?.focus();
    onChange();
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!latest || !comparable) return;
    const input = event.currentTarget.elements.namedItem("threshold") as HTMLInputElement;
    const value = parseWatchThreshold(input.value, currency);
    if (!value) { setError(true); input.focus(); return; }
    if (threshold?.amountMinor !== value.amountMinor) onChange({ threshold: value, start: latest });
    closeEditor();
  }
  return <div className={styles.watch}>
    {watch && <div className={styles.receipt}>
      <strong>Seuil suivi · {formatted}</strong>
      {!comparable ? <p>Comparaison suspendue en attendant une lecture avec un prix comparable en {currency}.</p>
        : crossing ? <p>Passage sous le seuil · de {formatObservedPrice(crossing.previous.value, "code")} à {formatObservedPrice(crossing.current.value, "code")}.
          <time className={styles.date} dateTime={crossing.current.observedAt}>{formatObservationTimestamp(crossing.current.observedAt)}</time></p>
        : <p>{watch.start.value.amountMinor < watch.threshold.amountMinor ? "Prix déjà sous le seuil à l’activation." : "Aucun passage sous le seuil observé depuis l’activation."}</p>}
      {readState === "partial" && <p className="demo-field-hint">Lecture partielle. Certaines observations peuvent manquer.</p>}
      {readState === "stale" && <p className="demo-field-hint">Lecture ancienne. Les prix correspondent aux observations datées.</p>}
    </div>}
    <details className="demo-history-disclosure" ref={details}>
      <summary>{watch ? "Gérer la veille" : "Suivre le prix"}</summary>
      <p className="demo-field-hint">Le prix est vérifié à la lecture de Mes listes. La veille prend fin au rechargement, à la fermeture de la démo ou au retrait du favori.</p>
      <form key={formatted ?? currency} onSubmit={submit} className={styles.form}>
        {comparable && <>
          <Field id={id} name="threshold" label={`Mon seuil en ${currency}`} inputMode="decimal" maxLength={20} autoComplete="off"
            defaultValue={threshold ? editableThreshold(threshold) : ""}
            onChange={() => setError(false)} error={error ? "Saisissez un montant positif dans la précision de cette devise." : undefined} />
          <Button type="submit" variant="secondary">{watch ? "Modifier le seuil" : "Activer la veille"}</Button>
        </>}
        {watch && <Button type="button" variant="secondary" onClick={stopWatch}>Arrêter la veille</Button>}
      </form>
    </details>
  </div>;
}
