import { importSources, sources, type ImportEstimate, type ImportFacts, type ImportPost, type ImportPostKey } from "@auto-world/fiscal-rules";
import styles from "../carte-grise/registration.module.css";
import { articleLabel, copy, formulaLabel, importDate, money, postNames, publicationLabel, reasonLabel, reasons } from "./import-labels";

function effect(from: string | null, covered: string, to: string | null) {
  return (from ? "En vigueur depuis le " + importDate(from) : "Date d’effet non établie · Période attestée depuis le " + importDate(covered))
    + (to ? " jusqu’au " + importDate(to) : "");
}

function Line({ item, post, facts }: { item: ImportPostKey | "refund"; post: ImportPost; facts: ImportFacts }) {
  const name = item === "refund" ? copy.family : postNames[item];
  const traces = post.rules.filter((rule, index, rules) => rules.findIndex(r => r.on === rule.on && r.source === rule.source) === index);
  const sourceCount = traces.length + (post.registrationRules ?? []).reduce((count, rule) => count + rule.sources.length, 0);
  let state, explanation;
  switch (post.status) {
    case "calculated": state = money(post.cents); explanation = formulaLabel(post.formula); break;
    case "estimate": state = "Devis estimatif · " + money(post.cents); explanation = post.assumptions + " · " + importDate(post.quotedOn); break;
    case "out-of-scope": state = post.reason === "Absence de débours confirmée sur pièce." ? "Sans frais" : "Non concerné"; explanation = reasonLabel(post.reason, item, facts); break;
    case "not-calculated":
      state = post.reason.startsWith("Obtenir un devis") ? copy.askEstimate : copy.unknown;
      explanation = reasonLabel(post.reason, item, facts);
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
    <h3 id="import-result-title" tabIndex={-1}>{outside ? copy.outsideHeading : copy.estimate}</h3>
    {outside ? <>
      <p>{reasons["scope-excluded"]}</p>
      <p>{simulator}</p>
    </> : <>
      <p>Prix payé au vendeur · {price && "value" in price ? money(price.value) : copy.notProvided}</p>
      <div className={styles.total}>
        <span>{result.totalAdditionalCents !== undefined ? copy.total : copy.subtotal}</span>
        <strong>{result.totalAdditionalCents !== undefined ? money(result.totalAdditionalCents)
          : result.included.length ? money(result.subtotalCents!) : copy.noneCalculated}</strong>
      </div>
      {result.totalAdditionalCents !== undefined
        ? <p>{copy.subtotal} · {money(result.subtotalCents!)}</p>
        : <p>{copy.partial}</p>}
      {result.totalLandedCents !== undefined && <p>Total avec le prix payé · {money(result.totalLandedCents)}</p>}
      {result.included.length > 0 && <h4>{copy.included}</h4>}
      {result.included.map(key => <Line facts={result.facts} key={key} item={key} post={result.posts[key]} />)}
      {result.excluded.length > 0 && <h4>{copy.excluded}</h4>}
      {result.excluded.map(key => <Line facts={result.facts} key={key} item={key} post={result.posts[key]} />)}
      <h4>{copy.afterTitle}</h4>
      <Line facts={result.facts} item="refund" post={result.familyRefund} />
      <p>{copy.refundNote}</p>
      <details className="import-version">
        <summary>{copy.publication}</summary>
        <p className="import-publication">{publicationLabel(result.publication)}</p>
      </details>
      <p>{copy.disclaimer} {simulator}</p>
    </>}
  </section>;
}
