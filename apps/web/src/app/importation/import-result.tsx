import { importSources, sources, type ImportEstimate, type ImportPost } from "@auto-world/fiscal-rules";
import styles from "../carte-grise/registration.module.css";
import { articleLabel, copy, formulaLabel, importDate, money, postNames, reasonLabel, reasons } from "./import-labels";

function effect(from: string | null, covered: string, to: string | null) {
  return (from ? "En vigueur depuis le " + importDate(from) : "Date d’effet non établie · Période attestée depuis le " + importDate(covered))
    + (to ? " jusqu’au " + importDate(to) : "");
}

function Line({ name, post }: { name: string; post: ImportPost }) {
  const traces = post.rules.filter((rule, index, rules) => rules.findIndex(r => r.on === rule.on && r.source === rule.source) === index);
  const sourceCount = traces.length + (post.registrationRules ?? []).reduce((count, rule) => count + rule.sources.length, 0);
  let state, explanation;
  switch (post.status) {
    case "calculated": state = money(post.cents); explanation = formulaLabel(post.formula); break;
    case "estimate": state = "Devis estimatif · " + money(post.cents); explanation = post.assumptions + " · " + importDate(post.quotedOn); break;
    case "out-of-scope": state = copy.outOfScope; explanation = reasonLabel(post.reason, name); break;
    case "not-calculated":
      state = post.reason.startsWith("Obtenir un devis") ? copy.askEstimate : copy.unknown;
      explanation = reasonLabel(post.reason, name);
  }
  return <details className={styles.post}>
    <summary><span><span>{name}<strong>{state}</strong></span></span></summary>
    <div className={styles.postDetails}><p>{explanation}</p>
      {sourceCount > 0 && <details><summary>Voir les sources ({sourceCount})</summary><ul className={styles.sources}>
        {traces.map(({ source: id, on }) => {
          const s = importSources[id];
          return <li key={id + on}><a href={s.url} referrerPolicy="no-referrer">{articleLabel(s.article)}</a><span>{s.excerpt}</span>
            <span>{effect(s.effectiveFrom, s.coveredFrom, s.effectiveTo)}</span><span>Date retenue pour le calcul · {importDate(on)}</span></li>;
        })}
        {post.registrationRules?.map(rule => <li key={rule.version}>{rule.sources.map(id => <a key={id} href={sources[id].url} referrerPolicy="no-referrer">{articleLabel(sources[id].reference)}</a>)}
          <span>{effect(rule.effectiveFrom, rule.coveredFrom, rule.effectiveTo)}</span></li>)}
      </ul></details>}
    </div>
  </details>;
}

export function ImportResult({ result }: { result: ImportEstimate }) {
  const { corridor, history } = result.facts;
  const scope = corridor && "value" in corridor && corridor.value;
  const outside = scope === "excluded" || (scope === "de-fr-private-m1" && history && "value" in history && history.value === "previous-french");
  const simulator = <a href="https://www.service-public.gouv.fr/simulateur/calcul/cout-certificat-immatriculation">{copy.simulator}</a>;
  const price = result.pricePaidEuroCents;
  return <section className={styles.result} aria-labelledby="import-result-title">
    <h3 id="import-result-title" tabIndex={-1}>{copy.estimate}</h3>
    {outside ? <>
      <p>{simulator}</p>
      <p>{reasons["scope-excluded"]}</p>
    </> : <>
      <p>Prix payé au vendeur · {price && "value" in price ? money(price.value) : copy.notProvided}</p>
      <div className={styles.total}>
        <span>{copy.subtotal}</span>
        <strong>{result.included.length ? money(result.subtotalCents!) : copy.noneCalculated}</strong>
      </div>
      {result.totalAdditionalCents !== undefined
        ? <p><strong>Total des frais à avancer · {money(result.totalAdditionalCents)}</strong></p>
        : <p>{copy.partial}</p>}
      {result.totalLandedCents !== undefined && <p>Total avec le prix payé · {money(result.totalLandedCents)}</p>}
      {result.included.length > 0 && <h4>{copy.included}</h4>}
      {result.included.map(key => <Line key={key} name={postNames[key]} post={result.posts[key]} />)}
      {result.excluded.length > 0 && <h4>{copy.excluded}</h4>}
      {result.excluded.map(key => <Line key={key} name={postNames[key]} post={result.posts[key]} />)}
      <h4>{copy.afterTitle}</h4>
      <Line name={copy.family} post={result.familyRefund} />
      <p>{copy.refundNote}</p>
      <details className="import-version">
        <summary>{copy.publication}</summary>
        <p className="import-publication">Évaluation du {importDate(result.evaluatedOn)} · {result.publication}</p>
      </details>
      <p>{copy.disclaimer} {simulator}</p>
    </>}
  </section>;
}
