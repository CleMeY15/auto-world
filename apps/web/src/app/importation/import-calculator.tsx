"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { estimateImportDeFr, isCivilDate, type ImportEstimate } from "@auto-world/fiscal-rules";
import { parisToday } from "../carte-grise/registration-input";
import styles from "../carte-grise/registration.module.css";
import { cents, expenses, fieldError, importFacts, linkPrefix, readFragment, shareFragment, visible, type ExpenseInput, type Expenses, type Inputs } from "./import-input";
import { copy, fields, groups, importDate, money, postNames, type Field } from "./import-labels";
import { ImportResult } from "./import-result";

function subscribe(callback: () => void) {
  for (const event of ["hashchange","online","offline"]) window.addEventListener(event, callback);
  return () => { for (const event of ["hashchange","online","offline"]) window.removeEventListener(event, callback); };
}

export function OfficialStepsLink() {
  return <a className="site-nav" href="#demarches" onClick={event => {
    const target = document.getElementById("demarches");
    if (target) { event.preventDefault(); target.focus(); target.scrollIntoView(); }
  }}>{copy.officialSteps}</a>;
}

export function ImportCalculator() {
  const hash = useSyncExternalStore(subscribe, () => location.hash.startsWith(linkPrefix) ? location.hash : "", () => "");
  const [arrival, setArrival] = useState({ seen: "", link: "", sequence: 0 });
  if (arrival.seen !== hash) {
    setArrival(hash ? { seen: hash, link: hash, sequence: arrival.sequence + 1 } : { ...arrival, seen: "" });
  }
  return <section className="import-estimator">
    <h2 id="import-calculator-title">{copy.heading}</h2>
    <p role="status" className="import-arrival">{hash && (readFragment(hash) ? copy.shared : copy.invalidLink)}</p>
    <Calculator key={arrival.sequence} hash={arrival.link} />
  </section>;
}

function ShareLink({ input }: { input: Inputs }) {
  const [feedback, setFeedback] = useState({ message: "", fallback: "" });
  async function copyLink() {
    const link = location.origin + location.pathname + shareFragment(input);
    try {
      await navigator.clipboard.writeText(link);
      setFeedback({ message: copy.copied, fallback: "" });
    } catch {
      setFeedback({ message: copy.copyManually, fallback: link });
    }
  }
  return <div className="import-sharing">
    <p>{copy.sharing}</p>
    <button type="button" className={styles.secondary} onClick={copyLink}>{copy.copyLink}</button>
    <p role="status">{feedback.message}</p>
    {feedback.fallback && <label className={styles.field}>{copy.shareLink}
      <input value={feedback.fallback} readOnly onFocus={event => event.target.select()} />
    </label>}
  </div>;
}

function Calculator({ hash }: { hash: string }) {
  useEffect(() => {
    if (hash) document.getElementById("import-calculator-title")?.scrollIntoView({ block: "start" });
  }, [hash]);
  const [shared] = useState(() => readFragment(hash));
  const [input, setInput] = useState<Inputs>(shared ?? {});
  const [costs, setCosts] = useState<Expenses>({});
  const [result, setResult] = useState<ImportEstimate>();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState("");
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  function clearResult() { setResult(undefined); setMessage(""); }
  function update(key: Field, value: string) {
    setInput(previous => ({ ...previous, ...(key === "titleDate" ? { qualifiedTitleKm: "" } : {}), [key]: value }));
    clearResult();
  }
  function field(key: Field) {
    if (!visible(key, input)) return null;
    const [label, hint, format] = fields[key];
    const id = "import-" + key;
    const problem = fieldError(key, input);
    const error = checked[id] && problem;
    const props = { id, "data-invalid": !!problem, value: input[key] ?? "", "aria-invalid": !!error, "aria-describedby": id + "-help" };
    return <div key={id} className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {typeof format === "object" ? <select {...props} onChange={e => update(key, e.target.value)}>
        <option value="">{copy.choose}</option>{Object.entries(format).map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select> : <input {...props} type={format === "date" ? "date" : "text"} inputMode={format === "date" || format === "department" ? undefined : ["money","decimal","positiveDecimal"].includes(format) ? "decimal" : "numeric"} onChange={e => update(key, e.target.value)} />}
      <p id={id + "-help"}>{format === "date" && isCivilDate(input[key]) && <><time dateTime={input[key]}>{importDate(input[key]!)}</time> · </>}{hint} {error && <strong className="import-error">{error}</strong>}</p>
    </div>;
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-invalid=true]'));
    const invalid = problems[0];
    if (invalid) {
      setChecked(Object.fromEntries(problems.map(el => [el.id, true])));
      invalid.closest("details")?.setAttribute("open", "");
      invalid.focus();
      setMessage(copy.invalid);
      return;
    }
    if (!Object.values(input).some(Boolean)) { setMessage(copy.empty); return; }
    const today = parisToday(new Date());
    const estimate = estimateImportDeFr(importFacts(input, costs, today), today);
    setResult(estimate);
    const exact = estimate.totalAdditionalCents;
    setMessage(input.corridor === "excluded" ? "" : exact !== undefined ? "Total des frais à avancer · " + money(exact)
      : "Estimation partielle · " + (estimate.included.length ? "Sous-total " + money(estimate.subtotalCents!) : "Aucun poste calculé."));
    requestAnimationFrame(() => document.getElementById("import-result-title")?.focus());
  }
  function markField(target: EventTarget, show: boolean) {
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) {
      setChecked(previous => ({ ...previous, [target.id]: show }));
    }
  }
  return <>
    <details className="import-entry" open={!!hash}>
      <summary>{copy.openForm}</summary>
      <p>{copy.intro}</p>
      {!online && <p role="status">{copy.offline}</p>}
      <form className={styles.form} onSubmit={submit} onBlur={e => markField(e.target, true)} onChangeCapture={e => markField(e.target, false)} autoComplete="off">
        {groups.map(([label, keys], index) => index === 0 ?
          <div className={styles.fields} key={label}>{keys.map(field)}</div> :
          <details key={label}><summary>{label}</summary><div className={styles.fields}>{keys.map(field)}</div></details>)}
        <details><summary>{copy.expenses}</summary><div className={styles.fields}>{expenses.map(name => {
          const cost = costs[name] ?? {};
          function change(values: ExpenseInput) { clearResult(); setCosts(previous => ({ ...previous, [name]: { ...previous[name], ...values } })); }
          const badAmount = cost.status === "quote" && cents(cost.amount ?? "") === undefined;
          const badDate = cost.status === "quote" && !isCivilDate(cost.date);
          return <div className={styles.field} key={name}><label htmlFor={"expense-" + name}>{postNames[name]}</label>
            <select id={"expense-" + name} value={cost.status ?? ""} onChange={e => change({ status: e.target.value })}>
              <option value="">{copy.getQuote}</option><option value="quote">{copy.datedQuote}</option>{name !== "ct" && <option value="absent">{copy.noExpense}</option>}
            </select>
            {cost.status === "quote" && <>
              <label htmlFor={name + "-amount"}>{copy.quoteAmount}</label><input id={name + "-amount"} inputMode="decimal" value={cost.amount ?? ""} onChange={e => change({ amount: e.target.value })} data-invalid={badAmount} aria-invalid={!!checked[name + "-amount"] && badAmount} aria-describedby={name + "-hint"} />
              <label htmlFor={name + "-date"}>{copy.quoteDate}</label><input type="date" id={name + "-date"} value={cost.date ?? ""} onChange={e => change({ date: e.target.value })} data-invalid={badDate} aria-invalid={!!checked[name + "-date"] && badDate} aria-describedby={name + "-hint"} />
              <p id={name + "-hint"}>{(checked[name + "-amount"] && badAmount) || (checked[name + "-date"] && badDate) ? <strong className="import-error">{copy.invalidQuote}</strong> : copy.quoteScope}</p></>}
          </div>;
        })}</div></details>
        <button className="aw-button" type="submit">{copy.calculate}</button>
      </form>
      <p role="status">{message}</p>
      {result && <ShareLink input={input} />}
    </details>
    {result && <ImportResult result={result} />}
  </>;
}
