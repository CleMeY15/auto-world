"use client";

import { Banner, Button, Field, Skeleton } from "@auto-world/design-system/primitives";
import { LISTING_TEXT_MAX_LENGTH, type CorrectionInput, type CorrectionInputs, type ListingAnalysisResult, type ListingFieldName, type ListingSuggestion, type ReferenceMonth } from "@auto-world/listing-parser";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";

import { recordAnalyserEvent } from "../../analyser/analytics";
import { analysisOutcome, referenceMonth, runAnalysis } from "../../analyser/analysis";
import { FIELD_LABELS, formatInteger, summaryText } from "../../analyser/copy";
import { EXAMPLE_LISTING } from "../../analyser/example";
import { BROUGHT_LISTINGS_LIMIT, createBroughtListingsStore, sameListingText, SOURCE_URL_MAX_LENGTH, type BroughtListing } from "../../analyser/store";
import { AnalysisSheet } from "./analysis-sheet";
import { BroughtComparison } from "./brought-comparison";

type InputError = "empty" | "too_long" | "url";

interface CurrentAnalysis {
  readonly sequence: number;
  readonly ignoredSuggestions: readonly string[];
  readonly text: string;
  readonly sourceUrl: string;
  readonly analyzedAt: string;
  readonly reference: ReferenceMonth;
  readonly corrections: CorrectionInputs;
  readonly durationMs: number;
  readonly result: ListingAnalysisResult;
}

function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

function validUrl(value: string): boolean {
  if (value.trim() === "") return true;
  try {
    const url = new URL(value.trim());
    return (url.protocol === "https:" || url.protocol === "http:") && value.length <= SOURCE_URL_MAX_LENGTH;
  } catch {
    return false;
  }
}

const UNSAVED = "La modification n’a pas été enregistrée dans ce navigateur.";
const NO_IGNORED: readonly string[] = [];

const ERROR_COPY: Readonly<Record<InputError, string>> = {
  empty: "Collez le texte d’une annonce avant de lancer l’analyse.",
  too_long: `Le texte dépasse ${formatInteger(LISTING_TEXT_MAX_LENGTH)} caractères. Gardez le titre, la description et les caractéristiques.`,
  url: "Saisissez une adresse qui commence par https://, ou laissez ce champ vide.",
};

export function AnalyserApp() {
  const [store] = useState(() => createBroughtListingsStore());
  const comparison = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [text, setText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [inputError, setInputError] = useState<InputError>();
  const [analyzing, setAnalyzing] = useState(false);
  const [current, setCurrent] = useState<CurrentAnalysis>();
  const [announcement, setAnnouncement] = useState("");
  const [comparisonNotice, setComparisonNotice] = useState<string>();
  const [failedEdits, setFailedEdits] = useState<ReadonlySet<string>>(() => new Set());
  const [storageNotice, setStorageNotice] = useState<string>();
  const [adding, setAdding] = useState(false);
  const analysisSequence = useRef(0);
  const addingSequence = useRef<number | undefined>(undefined);
  const drafts = useRef(new Map<string, { corrections: CorrectionInputs; ignoredSuggestions: readonly string[] }>());
  const focusTarget = useRef<string | undefined>(undefined);
  const pendingAnalysis = useRef<number | undefined>(undefined);

  useEffect(() => {
    store.hydrate();
    const onStorage = (event: StorageEvent) => store.reconcileStorageEvent(event);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      analysisSequence.current = -1;
      if (pendingAnalysis.current !== undefined) window.clearTimeout(pendingAnalysis.current);
    };
  }, [store]);

  useEffect(() => {
    const target = focusTarget.current;
    if (target === undefined) return;
    focusTarget.current = undefined;
    const element = document.getElementById(target);
    element?.focus();
    element?.scrollIntoView({ block: "nearest" });
  });

  const length = text.length;
  const tooLong = length > LISTING_TEXT_MAX_LENGTH;
  const shownError: InputError | undefined = tooLong ? "too_long" : inputError === "too_long" ? undefined : inputError;
  const stale = current !== undefined && (current.text !== text || current.sourceUrl !== sourceUrl.trim());
  const storedMatch = current === undefined ? undefined : comparison.listings.find((listing) => sameListingText(listing.text, current.text));

  function startAnalysis(nextText: string, nextUrl: string, stored?: BroughtListing) {
    const sequence = ++analysisSequence.current;
    const draft = drafts.current.get(nextText.trim());
    const corrections = stored?.corrections ?? draft?.corrections ?? {};
    const ignoredSuggestions = stored ? stored.ignoredSuggestions ?? NO_IGNORED : draft?.ignoredSuggestions ?? NO_IGNORED;
    setAdding(false);
    setAnnouncement("");
    setAnalyzing(true);
    setComparisonNotice(undefined);
    setFailedEdits(new Set());
    if (pendingAnalysis.current !== undefined) window.clearTimeout(pendingAnalysis.current);
    // Yield one task so the busy state paints before the (short) synchronous analysis.
    pendingAnalysis.current = window.setTimeout(() => {
      pendingAnalysis.current = undefined;
      const started = performance.now();
      const now = new Date();
      const reference = referenceMonth(now);
      const result = runAnalysis(nextText, reference, corrections);
      const durationMs = performance.now() - started;
      setCurrent({ sequence, text: nextText, sourceUrl: nextUrl, analyzedAt: now.toISOString(), reference, corrections, ignoredSuggestions, durationMs, result });
      setAnalyzing(false);
      const outcome = analysisOutcome(result);
      recordAnalyserEvent({ eventName: "analysis_completed", outcome });
      if (result.status === "analyzed") {
        setAnnouncement(outcome === "empty"
          ? "Analyse terminée : aucune information reconnue."
          : `Analyse terminée : ${summaryText(result.analysis, ignoredSuggestions)}.`);
      }
      focusTarget.current = "analysis-title";
    }, 0);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error: InputError | undefined = text.trim() === "" ? "empty" : tooLong ? "too_long" : !validUrl(sourceUrl) ? "url" : undefined;
    if (error !== undefined) {
      setInputError(error);
      setAnnouncement("");
      document.getElementById(error === "url" ? "listing-url" : "listing-text")?.focus();
      if (error === "too_long") recordAnalyserEvent({ eventName: "analysis_completed", outcome: "too_long" });
      return;
    }
    setInputError(undefined);
    const stored = comparison.listings.find((listing) => sameListingText(listing.text, text));
    startAnalysis(text, sourceUrl.trim(), stored);
  }

  function clearInput() {
    setText("");
    setSourceUrl("");
    setInputError(undefined);
    document.getElementById("listing-text")?.focus();
  }

  function fillExample() {
    setText(EXAMPLE_LISTING);
    setSourceUrl("");
    setInputError(undefined);
    document.getElementById("listing-text")?.focus();
  }

  function reportUnsaved() {
    recordAnalyserEvent({ eventName: "storage_failed", outcome: "error" });
    setComparisonNotice(UNSAVED);
    setAnnouncement(UNSAVED);
  }

  function showEditState(key: string, saved: boolean) {
    setFailedEdits((failures) => {
      const next = new Set(failures);
      if (saved) next.delete(key);
      else next.add(key);
      return next;
    });
    if (!saved) {
      recordAnalyserEvent({ eventName: "storage_failed", outcome: "error" });
      setAnnouncement(UNSAVED);
    }
  }

  async function correct(field: ListingFieldName, input: CorrectionInput | undefined) {
    if (current === undefined || addingSequence.current === current.sequence) return;
    const next = { ...current.corrections };
    if (input === undefined) delete next[field];
    else next[field] = input;
    const result = runAnalysis(current.text, current.reference, next);
    const newField = result.status === "analyzed" ? result.analysis.fields[field] : undefined;
    if (input?.suggestionId && newField?.origin !== "confirmed") {
      setAnnouncement("Vérifiez d’abord que le modèle correspond à la marque indiquée.");
      return;
    }
    setCurrent({ ...current, corrections: next, result });
    drafts.current.set(current.text.trim(), { corrections: next, ignoredSuggestions: current.ignoredSuggestions });
    const remaining = result.status === "analyzed" ? result.analysis.suggestions.find((item) =>
      item.field === field && !current.ignoredSuggestions.includes(item.id)) : undefined;
    focusTarget.current = newField === undefined && remaining ? `confirm-${remaining.id}` : `edit-${field}`;
    const confirmed = newField?.origin === "confirmed";
    const updated = storedMatch === undefined || await store.updateCorrections(storedMatch.id, { [field]: input });
    recordAnalyserEvent({ eventName: "value_corrected", outcome: updated ? "success" : "error" });
    if (analysisSequence.current !== current.sequence) return;
    showEditState(field, updated);
    if (updated && confirmed) setAnnouncement(`Valeur confirmée pour le champ « ${FIELD_LABELS[field]} ».`);
  }

  async function ignore(suggestion: ListingSuggestion, nextFocus: string) {
    if (current === undefined || addingSequence.current === current.sequence) return;
    const ignoredSuggestions = [...current.ignoredSuggestions, suggestion.id];
    setCurrent({ ...current, ignoredSuggestions });
    drafts.current.set(current.text.trim(), { corrections: current.corrections, ignoredSuggestions });
    focusTarget.current = nextFocus;
    const updated = storedMatch === undefined || await store.ignoreSuggestion(storedMatch.id, suggestion.id);
    if (analysisSequence.current !== current.sequence) return;
    showEditState(suggestion.id, updated);
    if (updated) setAnnouncement(`Suggestion ignorée pour le champ « ${FIELD_LABELS[suggestion.field]} ».`);
  }

  async function addToComparison() {
    if (current === undefined || addingSequence.current === current.sequence) return;
    addingSequence.current = current.sequence;
    setAdding(true);
    const added = await store.add({
      text: current.text,
      ...(current.sourceUrl ? { sourceUrl: current.sourceUrl } : {}),
      corrections: current.corrections,
      ignoredSuggestions: current.ignoredSuggestions,
    });
    if (addingSequence.current === current.sequence) addingSequence.current = undefined;
    recordAnalyserEvent({ eventName: "comparison_added", outcome: added.ok ? "success" : "error" });
    if (analysisSequence.current !== current.sequence) return;
    setAdding(false);
    if (!added.ok) {
      if (added.reason === "unsaved") {
        reportUnsaved();
        return;
      }
      const message = added.reason === "full"
        ? `La comparaison contient déjà ${BROUGHT_LISTINGS_LIMIT} annonces. Retirez-en une pour ajouter celle-ci.`
        : added.reason === "duplicate" ? "Cette annonce est déjà dans votre comparaison." : "La comparaison n’est pas disponible pour le moment.";
      setComparisonNotice(message);
      setAnnouncement(message);
      return;
    }
    setComparisonNotice(undefined);
    setAnnouncement("Annonce ajoutée à votre comparaison.");
    focusTarget.current = "analysis-in-comparison";
  }

  function openStored(listing: BroughtListing) {
    setText(listing.text);
    setSourceUrl(listing.sourceUrl ?? "");
    setInputError(undefined);
    startAnalysis(listing.text, listing.sourceUrl ?? "", listing);
  }

  async function removeStored(listing: BroughtListing, position: number) {
    const sequence = analysisSequence.current;
    const removed = await store.remove(listing.id);
    recordAnalyserEvent({ eventName: "comparison_removed", outcome: removed === "saved" ? "success" : "error" });
    if (analysisSequence.current !== sequence) return;
    if (removed !== "saved" && removed !== "session") {
      const message = removed === "corrupt"
        ? "La comparaison enregistrée est illisible. Rien n’a été retiré."
        : removed === "failed" ? "Le retrait n’a pas été enregistré." : "Cette annonce ne figure plus dans votre comparaison.";
      setStorageNotice(message);
      setAnnouncement(message);
      return;
    }
    const remaining = store.getSnapshot().listings;
    if (removed === "session") {
      const message = "Annonce retirée pour cette session seulement. Le retrait n’a pas été enregistré.";
      setStorageNotice(message);
      setAnnouncement(message);
    } else {
      setStorageNotice(undefined);
      setAnnouncement(`Annonce retirée de la comparaison. ${remaining.length} sur ${BROUGHT_LISTINGS_LIMIT}.`);
    }
    const next = remaining[Math.min(position, remaining.length - 1)];
    focusTarget.current = next ? `comparison-remove-${next.id}` : "comparison-title";
  }

  async function resetComparison() {
    const sequence = analysisSequence.current;
    const reset = await store.reset();
    if (analysisSequence.current !== sequence) return;
    if (!reset && store.getSnapshot().failure !== undefined) {
      setStorageNotice(UNSAVED);
      setAnnouncement(UNSAVED);
    } else {
      setStorageNotice(undefined);
      focusTarget.current = "comparison-title";
    }
  }

  const counterId = "listing-text-counter";
  const errorId = "listing-text-error";

  return (
    <>
      <p className="analyser-live" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
      <div className="analyser-layout">
        <section className="analyser-input" aria-labelledby="analyser-input-title">
          <h2 id="analyser-input-title" className="analyser-visually-hidden">Texte à analyser</h2>
          <form method="dialog" noValidate onSubmit={submit}>
            <div className="aw-field analyser-text-field">
              <label className="aw-field__label" htmlFor="listing-text">Texte de l’annonce</label>
              <p className="aw-field__hint" id="listing-text-hint">Copiez tout le texte, titre compris. L’analyse se fait sur cet appareil : le texte n’est envoyé nulle part.</p>
              <textarea
                id="listing-text"
                className="aw-field__control analyser-textarea"
                value={text}
                rows={10}
                spellCheck={false}
                autoComplete="off"
                aria-describedby={["listing-text-hint", counterId, shownError && shownError !== "url" ? errorId : undefined].filter(Boolean).join(" ")}
                aria-invalid={shownError === "empty" || shownError === "too_long" ? true : undefined}
                onChange={(event) => {
                  setText(event.target.value);
                  if (inputError === "empty" && event.target.value.trim() !== "") setInputError(undefined);
                }}
              />
              <p className={`analyser-counter${tooLong ? " analyser-counter--over" : ""}`} id={counterId}>
                {formatInteger(length)} / {formatInteger(LISTING_TEXT_MAX_LENGTH)} caractères
              </p>
              {shownError === "empty" || shownError === "too_long" ? <p className="aw-field__error" id={errorId}>{ERROR_COPY[shownError]}</p> : null}
            </div>
            <Field
              id="listing-url"
              label="Lien de l’annonce (facultatif)"
              hint="Conservé tel quel pour retrouver l’annonce. AutoFindex ne l’ouvre jamais."
              type="url"
              inputMode="url"
              autoComplete="off"
              maxLength={SOURCE_URL_MAX_LENGTH}
              value={sourceUrl}
              error={shownError === "url" ? ERROR_COPY.url : undefined}
              onChange={(event) => {
                setSourceUrl(event.target.value);
                if (inputError === "url") setInputError(undefined);
              }}
            />
            <div className="site-actions analyser-actions">
              <Button type="submit" loading={analyzing}>{analyzing ? "Analyse en cours…" : "Analyser l’annonce"}</Button>
              {text === "" ? (
                <Button variant="secondary" onClick={fillExample}>Essayer un exemple fictif</Button>
              ) : (
                <Button variant="secondary" onClick={clearInput}>Effacer</Button>
              )}
            </div>
          </form>
          {!online ? (
            <Banner tone="info" className="analyser-offline">Vous êtes hors connexion. L’analyse fonctionne quand même : elle se fait entièrement sur cet appareil.</Banner>
          ) : null}
        </section>
        <section
          className="analyser-result"
          aria-labelledby={current?.result.status === "analyzed" ? "analysis-title" : "analysis-empty-title"}
          aria-busy={analyzing || undefined}
          data-analysis-ms={current === undefined ? undefined : current.durationMs.toFixed(2)}
        >
          {analyzing ? (
            <div className="analyser-skeleton" aria-hidden="true">
              <Skeleton className="analyser-skeleton-title" />
              <Skeleton />
              <Skeleton className="analyser-skeleton-short" />
              <Skeleton className="analyser-skeleton-block" />
            </div>
          ) : current?.result.status === "analyzed" ? (
            <AnalysisSheet
              key={current.sequence}
              analysis={current.result.analysis}
              reference={current.reference}
              analyzedAt={current.analyzedAt}
              sourceUrl={current.sourceUrl}
              stale={stale}
              inComparison={storedMatch !== undefined}
              comparison={comparison}
              notice={failedEdits.size > 0 ? UNSAVED : comparisonNotice}
              onAdd={addToComparison}
              onCorrect={correct}
              onIgnore={ignore}
              adding={adding}
              ignoredSuggestions={current.ignoredSuggestions}
            />
          ) : (
            <div className="analyser-empty">
              <h2 id="analysis-empty-title">Votre fiche apparaîtra ici</h2>
              <p>La fiche vous aide à préparer la suite.</p>
              <ol className="analyser-empty-blocks">
                <li><strong>Déclaré</strong> : ce que l’annonce affirme, avec l’extrait qui le montre.</li>
                <li><strong>À confirmer</strong> : les valeurs à rattacher au véhicule vendu.</li>
                <li><strong>Non précisé</strong> : ce qu’elle ne dit pas.</li>
                <li><strong>À vérifier</strong> : les incohérences repérées dans le texte.</li>
                <li><strong>À demander</strong> : les questions et documents pour le vendeur.</li>
              </ol>
            </div>
          )}
        </section>
      </div>
      <BroughtComparison snapshot={comparison} onOpen={openStored} onRemove={removeStored} onReset={resetComparison} notice={storageNotice} />
    </>
  );
}
