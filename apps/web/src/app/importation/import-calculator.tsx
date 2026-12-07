"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { estimateImportDeFr, isCivilDate, type ImportEstimate } from "@auto-world/fiscal-rules";
import { formatCivilDate, parisToday } from "../carte-grise/registration-input";
import styles from "../carte-grise/registration.module.css";
import { cents, expenses, fieldError, importFacts, linkPrefix, readFragment, shareFragment, visible, type ExpenseInput, type Expenses, type Inputs } from "./import-input";
import { copy, fields, groups, postNames, type Field } from "./import-labels";
import { ImportResult, money } from "./import-result";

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
  return <Calculator key={hash} hash={hash} />;
}

function Calculator({ hash }: { hash: string }) {
  const [shared] = useState(() => readFragment(hash));
  const [input, setInput] = useState<Inputs>(shared ?? {});
  const [costs, setCosts] = useState<Expenses>({});
  const [result, setResult] = useState<ImportEstimate>();
  const [share, setShare] = useState("");
  const [message, setMessage] = useState("");
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  function clearResult() { setResult(undefined); setShare(""); setMessage(""); }
  function update(key: Field, value: string) {
    setInput(previous => ({ ...previous, ...(key === "titleDate" ? { qualifiedTitleKm: "" } : {}), [key]: value }));
    clearResult();
  }
  function field(key: Field) {
    if (!visible(key, input)) return null;
    const [label, hint, format] = fields[key];
    const id = "import-" + key;
    const error = fieldError(key, input);
    const props = { id, value: input[key] ?? "", "aria-invalid": !!error, "aria-describedby": id + "-help" };
    return <div key={id} className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {typeof format === "object" ? <select {...props} onChange={e => update(key, e.target.value)}>
        <option value="">{copy.choose}</option>{Object.entries(format).map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select> : <input {...props} type={format === "date" ? "date" : "text"} inputMode={format === "date" || format === "department" ? undefined : ["money","decimal","positiveDecimal"].includes(format) ? "decimal" : "numeric"} onChange={e => update(key, e.target.value)} />}
      <p id={id + "-help"}>{format === "date" && isCivilDate(input[key]) && <><time dateTime={input[key]}>{formatCivilDate(input[key]!)}</time> · </>}{hint} {error && <strong>{error}</strong>}</p>
    </div>;
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const invalid = e.currentTarget.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (invalid) {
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
    setMessage(input.corridor === "excluded" ? copy.outside : exact !== undefined ? "Total des frais à avancer · " + money(exact)
      : "Estimation partielle · " + (estimate.included.length ? "Sous-total " + money(estimate.subtotalCents!) : "Aucun poste calculé."));
    requestAnimationFrame(() => document.getElementById("import-result-title")?.focus());
  }
  return <section className="import-estimator">
    <details className="import-entry">
      <summary><h2>{copy.heading}</h2></summary>
      <p>{copy.intro}</p>
      {!online && <p role="status">{copy.offline}</p>}
      {hash && <p>{shared ? copy.shared : copy.invalidLink}</p>}
      <form className={styles.form} onSubmit={submit} autoComplete="off">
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
              <label htmlFor={name + "-amount"}>{copy.quoteAmount}</label><input id={name + "-amount"} inputMode="decimal" value={cost.amount ?? ""} onChange={e => change({ amount: e.target.value })} aria-invalid={badAmount} aria-describedby={name + "-hint"} />
              <label htmlFor={name + "-date"}>{copy.quoteDate}</label><input type="date" id={name + "-date"} value={cost.date ?? ""} onChange={e => change({ date: e.target.value })} aria-invalid={badDate} aria-describedby={name + "-hint"} />
              <p id={name + "-hint"}>{badAmount || badDate ? copy.invalidQuote : copy.quoteScope}</p></>}
          </div>;
        })}</div></details>
        <button className="aw-button" type="submit">{copy.calculate}</button>
      </form>
      <p role="status">{message}</p>
      {result && <div className="import-sharing"><p>{copy.sharing}</p>
        <button type="button" className={styles.secondary} onClick={() => setShare(location.origin + location.pathname + shareFragment(input))}>{copy.shareButton}</button>
        {share && <label>{copy.shareLink}<input className={styles.fallback} value={share} readOnly onFocus={e => e.target.select()} /></label>}
      </div>}
    </details>
    {result && <ImportResult result={result} />}
  </section>;
}
