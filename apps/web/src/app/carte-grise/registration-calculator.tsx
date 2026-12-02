"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import {
  estimateRegistration, registrationFr20261202, regions, sources, type Estimate, type Post,
} from "@auto-world/fiscal-rules";
import { emptyFields, energies, parisToday, readFields, scopes, timings, titles, toFacts, type Fields } from "./registration-input";
import styles from "./registration.module.css";

const postNames = { Y1: "Taxe régionale", Y4: "Taxe fixe", Y5: "Redevance d’acheminement" } as const;
const posts = ["Y1", "Y4", "Y5"] as const;
const reasons: Record<Extract<Post, { reason: string }>["reason"], string> = {
  "scope-unknown": "Confirmez votre situation.",
  "scope-excluded": "Utilisez le simulateur officiel pour cette démarche.",
  "event-unknown": "Indiquez le titre taxable, le type de date et la date de délivrance correspondante.",
  "region-unknown": "Indiquez la région compétente pour le titre taxable.",
  "power-unknown": "Indiquez la puissance fiscale P.6 en CV, avec un entier positif.",
  "energy-unknown": "Indiquez l’énergie figurant en P.3.",
  "first-registration-invalid": "Indiquez la date B de première immatriculation, au plus tard à la délivrance du titre.",
  "fact-conflict": "Deux informations se contredisent. Vérifiez le titre et la démarche.",
  "leap-anniversary": "Le tarif dépend de la convention retenue pour le dixième anniversaire d’un 29 février.",
  "coverage-gap": "Le barème applicable à cette date n’est pas établi dans les sources vérifiées.",
  "rule-conflict": "Deux règles couvrent la même date. Le montant reste à confirmer.",
  "shipment-transition": "Le tarif peut changer entre la délivrance et l’envoi. Vérifiez la redevance sur le simulateur officiel.",
  "shipment-date-unknown": "Indiquez la date d’envoi ou la date de délivrance du titre taxable.",
  "stale-source": "La source doit être vérifiée de nouveau avant de chiffrer ce poste.",
};

const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
function money(cents: number) {
  return euro.format(cents / 100);
}

function displayDate(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function subscribeHash(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

const getHash = () => window.location.hash;
const getEmptyHash = () => "";
const getOnline = () => window.navigator.onLine;
const getServerOnline = () => true;
const subscribeHydration = () => () => {};
const hydrated = () => true;
const serverHydrated = () => false;

function Options({ values }: { values: Record<string, string> }) {
  return (
    <>
      <option value="">Choisir…</option>
      {Object.entries(values).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </>
  );
}

function postAmount(post: Post) {
  if (post.status === "calculated") return money(post.cents);
  return post.status === "out-of-scope" ? "Hors périmètre" : "Non calculé";
}

function PostDetails({ code, post }: { code: keyof Estimate["posts"]; post: Post }) {
  return (
    <details className={styles.post}>
      <summary>
        <span><span>
          <span>{postNames[code]} <span className={styles.muted}>({code})</span></span>
          <strong>{postAmount(post)}</strong>
        </span></span>
      </summary>
      <div className={styles.postDetails}>
        <p>{post.status === "calculated" ? post.formula : reasons[post.reason]}</p>
        {post.effectiveDate ? <p>Date utilisée · {displayDate(post.effectiveDate)}</p> : null}
        {post.rules.length ? (
          <ul className={styles.sources}>
            {post.rules.map((rule) => (
              <li key={rule.version}>
                {rule.sources.map((id) => (
                  <a key={id} href={sources[id].url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                    {sources[id].reference} <span className={styles.visuallyHidden}>(nouvel onglet)</span>
                  </a>
                ))}
                <span className={styles.muted}>
                  {rule.effectiveFrom ? `Effet au ${displayDate(rule.effectiveFrom)}` : "Date d’effet non établie"}
                  {rule.effectiveTo ? ` · Fin le ${displayDate(rule.effectiveTo)}` : ""}
                  {rule.effectiveFrom === null ? ` · Période attestée à partir du ${displayDate(rule.coveredFrom)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </details>
  );
}

export function RegistrationCalculator() {
  const hash = useSyncExternalStore(subscribeHash, getHash, getEmptyHash);
  const online = useSyncExternalStore(subscribeOnline, getOnline, getServerOnline);
  const ready = useSyncExternalStore(subscribeHydration, hydrated, serverHydrated);
  const shared = hash.startsWith("#carte-grise?") ? new URLSearchParams(hash.slice("#carte-grise?".length)) : null;
  const sharedPublication = shared?.get("jeu");
  const supportedShare = sharedPublication === registrationFr20261202.id;
  const [draft, setDraft] = useState<{ hash: string; fields: Fields; evaluatedOn: string }>();
  const [copy, setCopy] = useState<{ message: string; fallback?: string }>();
  const matchingDraft = draft?.hash === hash ? draft : undefined;
  const fields = matchingDraft?.fields ?? (shared && supportedShare ? readFields(shared) : emptyFields);
  const facts = toFacts(fields);
  const evaluatedOn = matchingDraft?.evaluatedOn ?? (supportedShare ? parisToday(new Date()) : "");
  const estimate = evaluatedOn ? estimateRegistration(facts, evaluatedOn) : undefined;
  const incomplete = Object.values(fields).every((field) => field === "") ? "Renseignez le formulaire pour commencer." : "Complétez les informations dont vous disposez.";
  const titleNeedsCpi = fields.title === "taxable-cpi" || fields.title === "identical-after-cpi";
  const excluded = fields.scope === "excluded";
  const unavailable = shared && !supportedShare && !matchingDraft;
  const total = estimate?.totalCents;
  let announcement = "";
  if (estimate) {
    if (estimate.scope === "excluded") announcement = "Démarche hors périmètre.";
    else if (total !== undefined) announcement = `Total estimé ${money(total)}.`;
    else {
      const known = posts.filter((post) => estimate.posts[post].status === "calculated");
      announcement = known.length ? `Estimation partielle. ${known.map((post) => `${postNames[post]} ${postAmount(estimate.posts[post])}`).join(". ")}.`
        : "Aucun poste calculé. Consultez le détail.";
    }
  }

  function update(key: keyof Fields, value: string) {
    const regionChanged = key === "title" && (value === "definitive") !== (fields.title === "definitive");
    const eventChanged = (key === "title" || key === "timing") && fields[key] !== value;
    setDraft({
      hash,
      evaluatedOn,
      fields: { ...fields, ...(regionChanged ? { region: "" } : {}), ...(eventChanged ? { issue: "" } : {}), [key]: value },
    });
    setCopy(undefined);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDraft({ hash, fields, evaluatedOn: parisToday(new Date()) });
    setCopy(undefined);
  }

  async function copyResult(kind: "result" | "link") {
    if (!estimate) return;
    let payload: string;
    if (kind === "link") {
      const url = new URL(window.location.pathname, window.location.origin);
      const safe = readFields(new URLSearchParams(fields));
      const params = new URLSearchParams({ jeu: registrationFr20261202.id });
      for (const [key, value] of Object.entries(safe)) if (value) params.set(key, value);
      url.hash = `carte-grise?${params}`;
      payload = url.href;
    } else {
      payload = [
        "Estimation de carte grise",
        fields.issue && fields.timing ? `${timings[fields.timing as keyof typeof timings]} · ${displayDate(fields.issue)}` : "",
        ...posts.map((post) => `${postNames[post]} (${post}) — ${postAmount(estimate.posts[post])}`),
        total === undefined ? "" : `Total estimé — ${money(total)}`,
        `Barème ${registrationFr20261202.id}`,
      ].filter(Boolean).join("\n");
    }
    try {
      await window.navigator.clipboard.writeText(payload);
      setCopy({ message: kind === "link" ? "Lien copié." : "Résultat copié." });
    } catch {
      setCopy({ message: kind === "link" ? "Sélectionnez le lien pour le copier." : "Sélectionnez le résultat pour le copier.", fallback: payload });
    }
  }

  return (
    <section className={styles.calculator} aria-labelledby="registration-title">
      <div className={styles.intro}>
        <h1 id="registration-title">Estimer ma <span>carte grise</span></h1>
        <p>Pour l’achat d’une voiture d’occasion déjà immatriculée en France. Le calcul se fait sur cet appareil.</p>
        {!online ? <p role="status" className={styles.notice}>Hors ligne · Vous pouvez toujours calculer. Les liens officiels nécessitent une connexion.</p> : null}
        {unavailable ? <p role="status" className={styles.notice}>Le barème de ce lien est indisponible. Vous pouvez commencer une nouvelle estimation.</p> : null}
      </div>
      <div className={styles.layout}>
        <form className={styles.form} onSubmit={submit} noValidate>
          <div className={styles.field}>
            <label htmlFor="registration-scope">Votre situation</label>
            <p id="registration-scope-help">Vous êtes un particulier. Vous achetez une voiture VP d’occasion déjà immatriculée en France comme voiture de tourisme. Votre démarche est un changement de titulaire ordinaire, sans transformation ni régime particulier. La carte grise sera envoyée en métropole.</p>
            <select id="registration-scope" aria-describedby="registration-scope-help" value={fields.scope} onChange={(e) => update("scope", e.target.value)}>
              <Options values={scopes} />
            </select>
          </div>
          {!excluded ? (
            <div className={styles.fields}>
              <div className={styles.field}>
                <label htmlFor="registration-title-type">Titre et démarche</label>
                <select id="registration-title-type" value={fields.title} onChange={(e) => update("title", e.target.value)}>
                  <Options values={titles} />
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="registration-territory">{titleNeedsCpi ? "Région où la demande du CPI est adressée" : fields.title ? "Région de votre domicile habituel" : "Région compétente"}</label>
                <select id="registration-territory" disabled={!fields.title} value={fields.region} onChange={(e) => update("region", e.target.value)}>
                  <Options values={regions} />
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="registration-power">Puissance fiscale (P.6)</label>
                <input id="registration-power" type="number" inputMode="numeric" min="1" step="1" placeholder="En CV" value={fields.power} onChange={(e) => update("power", e.target.value)} />
              </div>
              <div className={styles.field}>
                <label htmlFor="registration-energy">Énergie (P.3)</label>
                <select id="registration-energy" value={fields.energy} onChange={(e) => update("energy", e.target.value)}>
                  <Options values={energies} />
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="registration-first">Première immatriculation (B)</label>
                <input id="registration-first" type="date" value={fields.first} onChange={(e) => update("first", e.target.value)} />
              </div>
              <div className={styles.field}>
                <label htmlFor="registration-timing">Type de date</label>
                <select id="registration-timing" value={fields.timing} onChange={(e) => update("timing", e.target.value)}>
                  <Options values={timings} />
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="registration-issue">{fields.timing === "payment" ? "Date du paiement rattaché au titre" : titleNeedsCpi ? "Date de délivrance du CPI taxable" : "Date de délivrance du titre taxable"}</label>
                <input id="registration-issue" type="date" aria-describedby="registration-issue-help" value={fields.issue} onChange={(e) => update("issue", e.target.value)} />
                <p id="registration-issue-help">La date de vente ne détermine pas le tarif.</p>
              </div>
              <details className={styles.optional} open={fields.shipping ? true : undefined}>
                <summary>Préciser la date d’envoi</summary>
                <div className={styles.field}>
                  <label htmlFor="registration-shipping">Envoi du titre définitif (facultatif)</label>
                  <input id="registration-shipping" type="date" value={fields.shipping} onChange={(e) => update("shipping", e.target.value)} />
                </div>
              </details>
            </div>
          ) : null}
          <button className="aw-button" type="submit" disabled={!ready}>Estimer le coût</button>
        </form>
        <section className={styles.result} aria-labelledby="registration-result">
          <h2 id="registration-result">Coût du certificat</h2>
          <p role="status" className={styles.visuallyHidden}>{announcement}</p>
          {estimate ? (
            <>
              {total !== undefined ? (
                <p className={styles.total}><span>Total estimé</span> <strong>{money(total)}</strong></p>
              ) : <p>{estimate.scope === "excluded" ? "Démarche hors périmètre." : "Ouvrez un poste pour savoir ce qui manque."}</p>}
              {facts.event && "value" in facts.event ? (
                <p className={styles.muted}>{timings[fields.timing as keyof typeof timings]} · {displayDate(facts.event.value.date)}</p>
              ) : null}
              {estimate.stale ? <p role="status" className={styles.notice}>Une source n’a pas été vérifiée depuis plus de 12 mois. Vérifiez les tarifs auprès de Service Public.</p> : null}
              {posts.map((post) => <PostDetails code={post} key={post} post={estimate.posts[post]} />)}
              {estimate.scope === "confirmed" ? (
                <p className={styles.muted}>Y2, malus CO₂ et masse, et taxes annuelles des sociétés ne s’appliquent pas à cette mutation ordinaire d’une voiture particulière déjà immatriculée en France.</p>
              ) : null}
              {estimate.scope === "confirmed" && posts.some((post) => estimate.posts[post].status === "calculated") ? (
                <div className={styles.actions}>
                  <button type="button" className={styles.secondary} onClick={() => copyResult("result")}>Copier le résultat</button>
                  <button type="button" className={styles.secondary} onClick={() => copyResult("link")}>Copier le lien</button>
                </div>
              ) : null}
              <span role="status">{copy?.message}</span>
              {copy?.fallback ? (
                <textarea className={styles.fallback} aria-label="Texte à copier" readOnly value={copy.fallback} onFocus={(event) => event.target.select()} />
              ) : null}
            </>
          ) : <p className={styles.muted}>{incomplete}</p>}
        </section>
      </div>
    </section>
  );
}
