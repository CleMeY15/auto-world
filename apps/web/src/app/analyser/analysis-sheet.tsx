"use client";

import { Banner, Button } from "@auto-world/design-system/primitives";
import {
  BODY_TYPES,
  COUNTRY_CODES,
  CURRENCIES,
  FUEL_TYPES,
  GEARBOXES,
  LISTING_FIELDS,
  parseCorrection,
  type CorrectionInput,
  type ExtractedField,
  type ListingAnalysisV1,
  type ListingEvidence,
  type ListingFieldName,
  type ListingSuggestion,
  type SuggestionReason,
  type ReferenceMonth,
} from "@auto-world/listing-parser";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { recordAnalyserEvent } from "../../analyser/analytics";
import { ANALYSER_TAXONOMY } from "../../analyser/analysis";
import {
  BODY_LABELS,
  checkMessage,
  COUNTRY_LABELS,
  FIELD_LABELS,
  formatFieldValue,
  FUEL_LABELS,
  GEARBOX_LABELS,
  MISSING_REASON_COPY,
  questionsText,
  requestCopy,
  sourceHost,
  summaryText,
  vehicleTitle,
} from "../../analyser/copy";
import { BROUGHT_LISTINGS_LIMIT, type BroughtSnapshot } from "../../analyser/store";

const CONFIRM_ACTION: Readonly<Record<ListingFieldName, string>> = {
  make: "C’est la marque",
  model: "C’est le modèle",
  registration: "C’est la date",
  mileage: "C’est le kilométrage",
  price: "C’est le prix",
  fuel: "C’est l’énergie",
  gearbox: "C’est la boîte",
  power: "C’est la puissance",
  body: "C’est la carrosserie",
  country: "C’est le pays de vente",
  postalCode: "C’est le code postal",
};

const SUGGESTION_REASON: Readonly<Record<SuggestionReason, string>> = {
  restricted_block: "L’intitulé du bloc ne rattache pas cette valeur au véhicule vendu.",
  qualified_price: "Le texte qui suit le montant empêche de l’identifier comme prix total.",
  contradictory_price_signal: "Un autre passage met en doute ce prix de vente.",
  limited_scope: "La phrase restreint ou met en doute cette valeur.",
  unlabeled_amount: "Montant sans libellé de prix de vente.",
  unlabeled_value: "Le contexte ne suffit pas à rattacher cette valeur au véhicule vendu.",
  several_vehicles: "Plusieurs véhicules sont mentionnés.",
  possibly_not_sold: "Ce véhicule est peut-être conservé par le vendeur.",
};

const dateTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

type EditorKind =
  | { readonly kind: "text"; readonly hint: string; readonly error: string; readonly inputMode?: "numeric" | "decimal" | "text" }
  | { readonly kind: "text+option"; readonly hint: string; readonly error: string; readonly optionLabel: string; readonly options: readonly (readonly [string, string])[]; readonly defaultOption: string }
  | { readonly kind: "select"; readonly options: (makeId: string | undefined) => readonly (readonly [string, string])[]; readonly emptyHint?: string };

const EDITORS: Readonly<Record<ListingFieldName, EditorKind>> = {
  make: { kind: "select", options: () => ANALYSER_TAXONOMY.makes.map((make) => [make.makeId, make.primaryName.value] as const) },
  model: {
    kind: "select",
    options: (makeId) => ANALYSER_TAXONOMY.models.filter((model) => model.makeId === makeId).map((model) => [model.modelId, model.primaryName.value] as const),
    emptyHint: "Indiquez d’abord la marque.",
  },
  registration: { kind: "text", hint: "Mois et année (03/2018) ou année seule (2018).", error: "Saisissez une date comme 03/2018 ou une année comme 2018.", inputMode: "numeric" },
  mileage: { kind: "text", hint: "En kilomètres, par exemple 85 000. Ajoutez « miles » si besoin.", error: "Saisissez un kilométrage, par exemple 85 000.", inputMode: "text" },
  price: {
    kind: "text+option", hint: "Montant total demandé, par exemple 12 500.", error: "Saisissez un montant, par exemple 12 500.",
    optionLabel: "Devise", options: CURRENCIES.map((currency) => [currency, currency] as const), defaultOption: "EUR",
  },
  fuel: { kind: "select", options: () => FUEL_TYPES.map((fuel) => [fuel, FUEL_LABELS[fuel]] as const) },
  gearbox: { kind: "select", options: () => GEARBOXES.map((gearbox) => [gearbox, GEARBOX_LABELS[gearbox]] as const) },
  power: {
    kind: "text+option", hint: "Par exemple 110.", error: "Saisissez une puissance, par exemple 110.",
    optionLabel: "Unité", options: [["kW", "kW"], ["ch", "ch"]], defaultOption: "kW",
  },
  body: { kind: "select", options: () => BODY_TYPES.map((body) => [body, BODY_LABELS[body]] as const) },
  country: { kind: "select", options: () => COUNTRY_CODES.map((country) => [country, COUNTRY_LABELS[country]] as const) },
  postalCode: { kind: "text", hint: "4 ou 5 chiffres.", error: "Saisissez 4 ou 5 chiffres.", inputMode: "numeric" },
};

function CorrectionEditor({ field, analysis, reference, onSave, onCancel, onRevert }: {
  readonly field: ListingFieldName;
  readonly analysis: ListingAnalysisV1;
  readonly reference: ReferenceMonth;
  readonly onSave: (input: CorrectionInput) => void;
  readonly onCancel: () => void;
  readonly onRevert?: () => void;
}) {
  const editor = EDITORS[field];
  const makeId = analysis.fields.make?.value.makeId;
  const selectOptions = editor.kind === "select" ? editor.options(makeId) : [];
  const [text, setText] = useState("");
  const [option, setOption] = useState(editor.kind === "text+option" ? editor.defaultOption : selectOptions[0]?.[0] ?? "");
  const [error, setError] = useState(false);
  const label = FIELD_LABELS[field];
  const inputId = `correction-${field}`;

  useEffect(() => { document.getElementById(inputId)?.focus(); }, [inputId]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: CorrectionInput = editor.kind === "select" ? { text: "", option } : editor.kind === "text+option" ? { text, option } : { text };
    const parsed = parseCorrection(field, input, { taxonomy: ANALYSER_TAXONOMY, reference, ...(makeId === undefined ? {} : { makeId }) });
    if (parsed === undefined) {
      setError(true);
      document.getElementById(inputId)?.focus();
      return;
    }
    onSave(input);
  }

  return (
    <form className="analysis-editor" method="dialog" noValidate onSubmit={save} aria-label={`Corriger : ${label}`}>
      {editor.kind === "select" ? (
        selectOptions.length === 0 ? (
          <p className="analysis-editor-hint">{editor.emptyHint}</p>
        ) : (
          <div className="analysis-editor-label">
            <label htmlFor={inputId}>{label}</label>
            <select id={inputId} className="site-select" value={option} onChange={(event) => setOption(event.target.value)}>
              {selectOptions.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </div>
        )
      ) : (
        <div className="analysis-editor-row">
          <div className="aw-field">
            <label className="aw-field__label" htmlFor={inputId}>{label}</label>
            <input
              id={inputId}
              className="aw-field__control"
              value={text}
              inputMode={editor.kind === "text" ? editor.inputMode : "decimal"}
              autoComplete="off"
              maxLength={40}
              aria-describedby={`${inputId}-hint${error ? ` ${inputId}-error` : ""}`}
              aria-invalid={error || undefined}
              onChange={(event) => { setText(event.target.value); setError(false); }}
            />
            <p className="aw-field__hint" id={`${inputId}-hint`}>{editor.hint}</p>
            {error ? <p className="aw-field__error" id={`${inputId}-error`}>{editor.error}</p> : null}
          </div>
          {editor.kind === "text+option" ? (
            <div className="analysis-editor-label">
              <label htmlFor={`${inputId}-option`}>{editor.optionLabel}</label>
              <select id={`${inputId}-option`} className="site-select" value={option} onChange={(event) => setOption(event.target.value)}>
                {editor.options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </div>
          ) : null}
        </div>
      )}
      <div className="site-actions analysis-editor-actions">
        {selectOptions.length > 0 || editor.kind !== "select" ? <Button type="submit">Enregistrer</Button> : null}
        <Button variant="secondary" onClick={onCancel}>Annuler</Button>
        {onRevert ? <Button variant="secondary" onClick={onRevert}>Revenir à l’annonce</Button> : null}
      </div>
    </form>
  );
}

function Excerpt({ span }: { readonly span: ListingEvidence }) {
  const { heading, sentence } = span;
  if (!sentence) return <q className="analysis-excerpt">{span.excerpt}</q>;
  const start = sentence.valueStart - sentence.start;
  const end = sentence.valueEnd - sentence.start;
  return (
    <q className="analysis-excerpt">
      {heading ? <>{heading.excerpt}<br /></> : null}
      {sentence.clippedStart ? "…" : null}{sentence.excerpt.slice(0, start)}
      <mark>{sentence.excerpt.slice(start, end)}</mark>
      {sentence.excerpt.slice(end)}{sentence.clippedEnd ? "…" : null}
    </q>
  );
}

function DeclaredRow({ field, analysis, reference, editing, onEdit, onCancel, onCorrect }: {
  readonly field: ExtractedField<ListingFieldName>;
  readonly analysis: ListingAnalysisV1;
  readonly reference: ReferenceMonth;
  readonly editing: boolean;
  readonly onEdit: () => void;
  readonly onCancel: () => void;
  readonly onCorrect: (input: CorrectionInput | undefined) => void;
}) {
  const label = FIELD_LABELS[field.field];
  const buyerValue = field.origin !== "declared";
  const corrected = field.origin === "corrected";
  const listingExcerpts = corrected ? field.replaced : field.evidence;
  return (
    <div className="analysis-field" data-field={field.field} data-origin={field.origin}>
      <dt>{label}</dt>
      <dd>
        <span className="analysis-value">{formatFieldValue(field)}</span>
        <span className={`analysis-origin${buyerValue ? " analysis-origin--user" : ""}`}>
          {field.origin === "confirmed" ? "Confirmé par vous" : corrected ? (field.replaced.length > 0 ? "Corrigé par vous" : "Renseigné par vous") : "Déclaré par l’annonce"}
        </span>
        {listingExcerpts.length > 0 ? (
          <span className="analysis-excerpts">
            {corrected ? "Dans l’annonce : " : null}
            {listingExcerpts.map((span, index) => <Excerpt key={`${span.start}-${index}`} span={span} />)}
          </span>
        ) : null}
        {editing ? (
          <CorrectionEditor field={field.field} analysis={analysis} reference={reference} onSave={onCorrect} onCancel={onCancel} {...(buyerValue ? { onRevert: () => onCorrect(undefined) } : {})} />
        ) : (
          <button type="button" className="analysis-edit" id={`edit-${field.field}`} aria-label={`Corriger : ${label}`} onClick={onEdit}>Corriger</button>
        )}
      </dd>
    </div>
  );
}

export function AnalysisSheet({ analysis, reference, analyzedAt, sourceUrl, stale, inComparison, comparison, notice, onAdd, onCorrect, onIgnore, adding, ignoredSuggestions }: {
  readonly analysis: ListingAnalysisV1;
  readonly reference: ReferenceMonth;
  readonly analyzedAt: string;
  readonly sourceUrl: string;
  readonly stale: boolean;
  readonly inComparison: boolean;
  readonly comparison: BroughtSnapshot;
  readonly notice?: string;
  readonly adding: boolean;
  readonly ignoredSuggestions: readonly string[];
  readonly onIgnore: (suggestion: ListingSuggestion, nextFocus: string) => void;
  readonly onAdd: () => void;
  readonly onCorrect: (field: ListingFieldName, input: CorrectionInput | undefined) => void;
}) {
  const [editing, setEditing] = useState<ListingFieldName>();
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const visibleFields = LISTING_FIELDS.flatMap((name) => {
    const field = analysis.fields[name];
    return field === undefined ? [] : [field as ExtractedField<ListingFieldName>];
  });
  const declared = visibleFields.filter((field) => field.origin === "declared");
  const supplied = visibleFields.filter((field) => field.origin !== "declared");
  const suggestions = analysis.suggestions.filter((item) => !ignoredSuggestions.includes(item.id));
  const suggestedFields = new Set(suggestions.map((item) => item.field));
  const missing = analysis.missing.filter((item) => !suggestedFields.has(item.field));
  const nothingRecognized = visibleFields.length === 0 && suggestions.length === 0;
  const makeId = analysis.fields.make?.value.makeId;
  const modelsForMake = makeId === undefined ? undefined : ANALYSER_TAXONOMY.models.filter((model) => model.makeId === makeId);
  const host = sourceHost(sourceUrl);
  const title = vehicleTitle(analysis);
  const questions = analysis.requests.filter((request) => request.kind === "question");
  const documents = analysis.requests.filter((request) => request.kind === "document");
  const full = comparison.listings.length >= BROUGHT_LISTINGS_LIMIT;
  const locked = comparison.status === "unhydrated" || comparison.status === "corrupt";
  const addReason = locked
    ? comparison.status === "corrupt" ? "La comparaison enregistrée est illisible : réinitialisez-la plus bas pour en commencer une nouvelle." : "Lecture de votre comparaison…"
    : full ? `La comparaison contient déjà ${BROUGHT_LISTINGS_LIMIT} annonces. Retirez-en une pour ajouter celle-ci.` : undefined;

  function correct(field: ListingFieldName, input: CorrectionInput | undefined) {
    setEditing(undefined);
    onCorrect(field, input);
  }

  function cancel(field: ListingFieldName) {
    setEditing(undefined);
    // Keep the original row as the scope of the delayed focus.
    const sheet = document.getElementById("analysis-title")?.closest("article");
    requestAnimationFrame(() => sheet?.querySelector<HTMLElement>(`#edit-${field}`)?.focus());
  }

  function renderFields(fields: readonly ExtractedField<ListingFieldName>[]) {
    return (
      <dl className="analysis-fields">
        {fields.map((field) => (
          <DeclaredRow
            key={field.field}
            field={field}
            analysis={analysis}
            reference={reference}
            editing={editing === field.field}
            onEdit={() => { if (!adding) setEditing(field.field); }}
            onCancel={() => cancel(field.field)}
            onCorrect={(input) => correct(field.field, input)}
          />
        ))}
      </dl>
    );
  }

  async function copyQuestions() {
    try {
      await navigator.clipboard.writeText(questionsText(analysis));
      setCopy("copied");
      recordAnalyserEvent({ eventName: "questions_copied", outcome: "success" });
    } catch {
      setCopy("failed");
      recordAnalyserEvent({ eventName: "questions_copied", outcome: "error" });
    }
  }

  return (
    <article className="analysis" aria-labelledby="analysis-title">
      <header className="analysis-header">
        <p className="analysis-provenance">
          <span className="analysis-badge">Apportée par vous</span>
          Analysée le <time dateTime={analyzedAt}>{dateTime.format(new Date(analyzedAt))}</time>
        </p>
        <h2 id="analysis-title" tabIndex={-1}>{title ?? "Fiche d’analyse"}</h2>
        {host ? (
          <p className="analysis-source">
            Source : <a href={sourceUrl} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer">{host}</a>
            <span className="analysis-muted"> · nouvel onglet, jamais ouvert par AutoFindex</span>
          </p>
        ) : null}
        <p className="analysis-summary">{summaryText(analysis, ignoredSuggestions)}</p>
        {stale ? <Banner tone="info">Le texte a changé depuis l’analyse. Relancez l’analyse pour mettre la fiche à jour.</Banner> : null}
        <div className="site-actions analysis-actions">
          {inComparison ? (
            <p className="analysis-in-comparison" id="analysis-in-comparison" tabIndex={-1}>
              Dans votre comparaison · <a className="site-nav" href="#comparaison">Voir la comparaison</a>
            </p>
          ) : (
            <Button onClick={onAdd} disabled={addReason !== undefined || editing !== undefined} loading={adding} aria-describedby={addReason ? "analysis-add-reason" : undefined}>Ajouter à la comparaison</Button>
          )}
          <Button variant="secondary" onClick={copyQuestions}>Copier les questions</Button>
        </div>
        {addReason && !inComparison ? <p className="analysis-muted" id="analysis-add-reason">{addReason}</p> : null}
        {notice ? <Banner tone="warning">{notice}</Banner> : null}
        {copy === "copied" ? <Banner tone="success">Questions et documents copiés. Collez-les dans votre message au vendeur.</Banner> : null}
        {copy === "failed" ? (
          <div className="analysis-copy-fallback">
            <Banner tone="warning">La copie automatique n’est pas disponible. Sélectionnez le texte ci-dessous pour le copier.</Banner>
            <label className="aw-field__label" htmlFor="analysis-questions-text">Questions et documents</label>
            <textarea id="analysis-questions-text" className="aw-field__control analyser-textarea" readOnly rows={8} value={questionsText(analysis)} />
          </div>
        ) : null}
      </header>

      {nothingRecognized ? (
        <Banner tone="warning" className="analysis-nothing">
          Aucune information reconnue. Vérifiez que vous avez collé le texte de l’annonce, et pas seulement son lien. Vous pouvez aussi renseigner les valeurs vous-même ci-dessous.
        </Banner>
      ) : null}

      <section className="analysis-block" aria-labelledby="block-declared">
        <h3 id="block-declared">Déclaré <span className="analysis-count">{declared.length}</span></h3>
        <p className="analysis-block-hint">Valeurs écrites dans l’annonce, non vérifiées. L’extrait entre guillemets montre d’où vient chaque valeur.</p>
        {declared.length === 0 ? <p className="analysis-muted">Aucune valeur déclarée reconnue.</p> : renderFields(declared)}
        {supplied.length > 0 ? <><h4>Vos valeurs</h4>{renderFields(supplied)}</> : null}
      </section>

      <section className="analysis-block" aria-labelledby="block-suggestions">
        <h3 id="block-suggestions" tabIndex={-1}>À confirmer <span className="analysis-count">{suggestions.length}</span></h3>
        {suggestions.length === 0 ? <p className="analysis-muted">Aucune suggestion à examiner.</p> : (
          <ul className="analysis-list">
            {suggestions.map((item, index) => {
              const value = formatFieldValue(item);
              const label = FIELD_LABELS[item.field];
              const action = CONFIRM_ACTION[item.field];
              const modelId = item.field === "model" && typeof item.value === "object" && "modelId" in item.value ? item.value.modelId : undefined;
              const incompatible = modelId !== undefined && modelsForMake !== undefined && !modelsForMake.some((model) => model.modelId === modelId);
              const next = suggestions[index + 1] ?? suggestions[index - 1];
              return (
                <li className="analysis-suggestion" key={item.id} data-field={item.field}>
                  <p><strong>{label}</strong> · {value}</p>
                  <p className="analysis-excerpts">{item.evidence.map((span) => <Excerpt key={span.start} span={span} />)}</p>
                  <p className="analysis-muted" id={`reason-${item.id}`}>
                    {incompatible ? "Ce modèle ne correspond pas à la marque indiquée." : SUGGESTION_REASON[item.reason]}
                  </p>
                  <div className="site-actions analysis-suggestion-actions">
                    <Button disabled={adding || incompatible} id={`confirm-${item.id}`} aria-label={`${action} — ${value}`} aria-describedby={`reason-${item.id}`}
                      onClick={() => correct(item.field, { text: "", suggestionId: item.id })}>{action}</Button>
                    <Button variant="secondary" disabled={adding} id={`ignore-${item.id}`} aria-label={`Ignorer la suggestion « ${label} · ${value} »`}
                      onClick={() => onIgnore(item, next ? `ignore-${next.id}` : "block-suggestions")}>Ignorer</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="analysis-block" aria-labelledby="block-missing">
        <h3 id="block-missing">Non précisé <span className="analysis-count">{missing.length}</span></h3>
        {missing.length === 0 ? <p className="analysis-muted">Aucun autre champ à renseigner.</p> : (
          <ul className="analysis-list">
            {missing.map((item) => (
              <li key={item.field} className="analysis-missing" data-field={item.field} data-reason={item.reason}>
                <span className="analysis-missing-label">{FIELD_LABELS[item.field]}</span>
                {MISSING_REASON_COPY[item.reason] ? <span className="analysis-muted">{MISSING_REASON_COPY[item.reason]}</span> : null}
                {item.field === "make" && item.reason !== "conflicting" ? <span className="analysis-muted">Le référentiel de démonstration ne contient que des marques fictives.</span> : null}
                {editing === item.field ? (
                  <CorrectionEditor field={item.field} analysis={analysis} reference={reference} onSave={(input) => correct(item.field, input)} onCancel={() => cancel(item.field)} />
                ) : (
                  <button type="button" className="analysis-edit" id={`edit-${item.field}`} disabled={adding} aria-label={`Renseigner : ${FIELD_LABELS[item.field]}`} onClick={() => setEditing(item.field)}>Renseigner</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="analysis-block" aria-labelledby="block-checks">
        <h3 id="block-checks">À vérifier <span className="analysis-count">{analysis.checks.length}</span></h3>
        {analysis.checks.length === 0 ? (
          <p className="analysis-muted">Aucune incohérence repérée dans le texte. Cela ne dit rien de l’état réel du véhicule.</p>
        ) : (
          <ul className="analysis-list">
            {analysis.checks.map((check, index) => (
              <li key={`${check.id}-${index}`} className="analysis-check" data-check={check.id}>
                <p>{checkMessage(check)}</p>
                {check.evidence.length > 0 ? (
                  <p className="analysis-excerpts">{check.evidence.map((span, spanIndex) => <Excerpt key={`${span.start}-${spanIndex}`} span={span} />)}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="analysis-block" aria-labelledby="block-requests">
        <h3 id="block-requests">À demander <span className="analysis-count">{analysis.requests.length}</span></h3>
        <h4>Questions</h4>
        <ul className="analysis-list analysis-requests">
          {questions.map((request, index) => <li key={`${request.id}-${request.field ?? ""}-${index}`} data-request={request.id}>{requestCopy(request).text}</li>)}
        </ul>
        <h4>Documents</h4>
        <ul className="analysis-list analysis-requests">
          {documents.map((request) => {
            const copy = requestCopy(request);
            return (
              <li key={request.id} data-request={request.id}>
                {copy.text}
                {copy.link ? <> · <a className="analysis-link" href={copy.link.href}>{copy.link.label}</a></> : null}
              </li>
            );
          })}
        </ul>
      </section>
    </article>
  );
}
