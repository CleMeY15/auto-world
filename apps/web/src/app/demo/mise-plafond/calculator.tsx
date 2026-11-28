"use client";

import { useState, useSyncExternalStore } from "react";
import { Field } from "@auto-world/design-system/primitives";
import { calculateBudget, example, fields, formatMoney, lot, type AmountField } from "../../../demo/bid-budget";

const labels: Record<AmountField, string> = {
  budget: "Budget tout compris", transport: "Transport", insurance: "Assurance",
  importation: "Importation", registration: "Immatriculation",
};

const subscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

export function BidCalculator() {
  const ready = useSyncExternalStore(subscribe, onClient, onServer);
  const [amounts, setAmounts] = useState(example);
  const result = calculateBudget(amounts);
  const missing = result.kind === "invalid" ? fields.filter(field => result.errors[field]) : [];
  const summary = result.kind === "ready" ? formatMoney(result.current.bid, "USD")
    : result.kind === "invalid" ? "Calcul en attente" : "Budget insuffisant";

  return <div className="guide-layout bid-layout">
    <section aria-labelledby="amounts">
      <h2 id="amounts">Budget et frais en euros</h2>
      <p className="guide-muted">{ready
        ? "Les quatre devis fictifs sont préremplis. Remplacez-les par vos montants. Saisissez 0 pour un poste gratuit et laissez vide un coût inconnu."
        : "Exemple en lecture seule. Vous pourrez modifier les montants dès que le calculateur sera prêt."}</p>
      <div className="bid-fields">
        {fields.map(field => <Field key={field} id={field} label={labels[field] + " (EUR)"}
          inputMode="decimal" autoComplete="off" spellCheck={false} readOnly={!ready}
          value={amounts[field]} error={result.kind === "invalid" ? result.errors[field] : undefined}
          onChange={event => setAmounts({ ...amounts, [field]: event.target.value })} />)}
      </div>
      <a href="#plafond" className="site-nav">Lire le résultat</a>
    </section>
    <section className="guide-aside bid-result" aria-labelledby="plafond">
      <h2 id="plafond" tabIndex={-1}>Mise plafond du lot</h2>
      <div role="status" aria-atomic="true">
        <p className="bid-amount">{summary}</p>
        {result.kind === "invalid" && <p>À vérifier : {missing.map(field => labels[field]).join(", ")}.</p>}
        {result.kind === "insufficient" && <p>Le premier palier de {formatMoney(result.first.bid, "USD")} exige {formatMoney(result.first.total, "EUR")} tout compris.</p>}
        {result.kind === "ready" && <p>Total tout compris : <strong>{formatMoney(result.current.total, "EUR")}</strong></p>}
      </div>
      {result.kind === "ready" && <>
        <dl className="bid-detail">
          <div><dt>Commission</dt><dd>{formatMoney(result.current.commission, "USD")}</dd></div>
          <div><dt>Mise avec commission</dt><dd>{formatMoney(result.current.subtotal, "USD")}</dd></div>
          <div><dt>Après conversion</dt><dd>{formatMoney(result.current.converted, "EUR")}</dd></div>
          <div><dt>Frais fixes</dt><dd>{formatMoney(result.fees, "EUR")}</dd></div>
        </dl>
        <p>Au palier suivant de <strong>{formatMoney(result.next.bid, "USD")}</strong>, le total atteindrait <strong>{formatMoney(result.next.total, "EUR")}</strong> et dépasserait votre budget.</p>
      </>}
      <details className="guide-support">
        <summary>Barème et change fictifs</summary>
        <p>Lot {lot.version}. Première mise et pas de mise de {formatMoney(lot.stepCents, "USD")}. La commission de {String(lot.commissionPercent)} % est arrondie au centime de dollar, puis le sous-total est converti au taux fixe de 1 USD pour {formatMoney(lot.euroCentsPerDollar, "EUR")}. Chaque demi-centime est arrondi vers le haut.</p>
        <p>Les quatre devis en euros s’ajoutent après conversion. Aucun tarif officiel ni impôt n’est calculé.</p>
      </details>
      <p className="guide-note guide-muted">Simulation locale. Aucune mise réelle. Vos saisies restent sur cette page et ne sont pas enregistrées.</p>
    </section>
  </div>;
}
