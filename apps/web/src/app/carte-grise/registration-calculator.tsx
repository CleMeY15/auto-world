"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import {
  estimateRegistration, registrationFr20261202, registrationFr20261202Original, regions, sources, type Estimate, type Post,
} from "@auto-world/fiscal-rules";
import {
  emptyFields, energies, formatCivilDate, needsPowerConfirmation, parisToday, powerConfirmationThreshold,
  readFields, readUniqueParam, scopes, timings, titles, toFacts, updateFields, type Fields,
} from "./registration-input";
import styles from "./registration.module.css";

const postNames = { Y1: "Taxe régionale", Y4: "Taxe fixe", Y5: "Redevance d’acheminement" } as const;
const posts = ["Y1", "Y4", "Y5"] as const;
const sharePublications = [registrationFr20261202, registrationFr20261202Original];
const revisedRuleVersions = new Set(registrationFr20261202.rules.flatMap(({ previousVersion }) => previousVersion ? [previousVersion] : []));
const conflictLabels: Record<keyof Fields, string> = {
  scope: "situation", title: "titre et démarche", region: "région", power: "puissance fiscale",
  energy: "énergie", first: "première immatriculation", timing: "type de date", issue: "date du titre",
  shipping: "date d’envoi",
};
const powerConfirmationMessage = `Au-delà de ${powerConfirmationThreshold} CV, vérifiez la rubrique P.6 et confirmez la valeur pour calculer Y1.`;
const reasons: Record<Extract<Post, { reason: string }>["reason"], string> = {
  "scope-unknown": "Confirmez votre situation.",
  "scope-excluded": "Utilisez le simulateur officiel pour cette démarche.",
  "event-unknown": "Indiquez le titre taxable, le type de date et la date de délivrance correspondante.",
  "region-unknown": "Indiquez la région compétente pour le titre taxable.",
  "power-unknown": "Indiquez la puissance fiscale P.6 en CV, avec un entier positif.",
  "energy-unknown": "Indiquez l’énergie figurant en P.3.",
  "first-registration-invalid": "Indiquez la date B de première immatriculation, au plus tard à la délivrance du titre.",
  "fact-conflict": "Deux informations se contredisent. Vérifiez les champs signalés du formulaire.",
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

function DateField({ id, label, value, onChange, invalid, hint }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  hint?: string;
}) {
  const confirmation = formatCivilDate(value);
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={invalid || undefined}
        aria-describedby={hint ? `${id}-confirmation ${id}-help` : `${id}-confirmation`} />
      <p id={`${id}-confirmation`} hidden={!confirmation}>{confirmation}</p>
      {hint ? <p id={`${id}-help`}>{hint}</p> : null}
    </div>
  );
}

function postAmount(post: Post) {
  if (post.status === "calculated") return money(post.cents);
  return post.status === "out-of-scope" ? "Hors périmètre" : "Non calculé";
}

function PostDetails({ code, post, explanation }: { code: keyof Estimate["posts"]; post: Post; explanation?: string }) {
  return (
    <details className={styles.post}>
      <summary>
        <span><span>
          <span>{postNames[code]} <span className={styles.muted}>({code})</span></span>
          <strong>{postAmount(post)}</strong>
        </span>
          {post.rules.some(({ version }) => revisedRuleVersions.has(version)) ? (
            <span className={styles.revision}>Preuve révisée depuis ce barème. Sources d’origine affichées.</span>
          ) : null}
        </span>
      </summary>
      <div className={styles.postDetails}>
        <p>{post.status === "calculated" ? post.formula : (explanation ?? reasons[post.reason])}</p>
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
  const sharedId = shared ? readUniqueParam(shared, "jeu") : undefined;
  const sharedPublication = sharePublications.find(({ id }) => id === sharedId);
  const sharedInput = shared && sharedPublication ? readFields(shared) : undefined;
  const [draft, setDraft] = useState<{
    hash: string; fields: Fields; conflicts: readonly (keyof Fields)[]; issueAlternatives: readonly string[];
    evaluatedOn: string; confirmedPower?: string;
  }>();
  const [copy, setCopy] = useState<{ hash: string; message: string; fallback?: string }>();
  const matchingDraft = draft?.hash === hash ? draft : undefined;
  const currentCopy = copy?.hash === hash ? copy : undefined;
  const fields = matchingDraft?.fields ?? sharedInput?.fields ?? emptyFields;
  const conflicts = matchingDraft?.conflicts ?? sharedInput?.conflicts ?? [];
  const issueAlternatives = matchingDraft?.issueAlternatives ?? sharedInput?.issueAlternatives ?? [];
  const powerConfirmed = matchingDraft?.confirmedPower === fields.power;
  const confirmPower = needsPowerConfirmation(fields.power) && !powerConfirmed;
  const facts = toFacts(fields, conflicts, powerConfirmed, issueAlternatives);
  const publication = sharedPublication ?? registrationFr20261202;
  const evaluatedOn = matchingDraft?.evaluatedOn ?? (sharedPublication ? parisToday(new Date()) : "");
  const estimate = evaluatedOn ? estimateRegistration(facts, evaluatedOn, publication) : undefined;
  const incomplete = Object.values(fields).every((field) => field === "") ? "Renseignez le formulaire pour commencer." : "Complétez les informations dont vous disposez.";
  const titleNeedsCpi = fields.title === "taxable-cpi" || fields.title === "identical-after-cpi";
  const excluded = fields.scope === "excluded";
  const unavailable = shared && !sharedPublication && !matchingDraft;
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
    setDraft({
      hash,
      evaluatedOn,
      conflicts: conflicts.filter((field) => field !== key),
      issueAlternatives: key === "issue" ? [] : issueAlternatives,
      confirmedPower: key === "power" ? undefined : matchingDraft?.confirmedPower,
      fields: updateFields(fields, conflicts, key, value),
    });
    setCopy(undefined);
  }

  function setPowerConfirmation(confirmed: boolean) {
    setDraft({ hash, fields, conflicts, issueAlternatives, evaluatedOn, confirmedPower: confirmed ? fields.power : undefined });
    setCopy(undefined);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDraft({ hash, fields, conflicts, issueAlternatives, confirmedPower: matchingDraft?.confirmedPower, evaluatedOn: parisToday(new Date()) });
    setCopy(undefined);
  }

  async function copyResult(kind: "result" | "link") {
    if (!estimate || (kind === "link" && conflicts.length)) return;
    let payload: string;
    if (kind === "link") {
      const url = new URL(window.location.pathname, window.location.origin);
      const { fields: safe } = readFields(new URLSearchParams(fields));
      const params = new URLSearchParams({ jeu: publication.id });
      for (const [key, value] of Object.entries(safe)) if (value) params.set(key, value);
      url.hash = `carte-grise?${params}`;
      payload = url.href;
    } else {
      payload = [
        "Estimation de carte grise",
        fields.issue && fields.timing ? `${timings[fields.timing as keyof typeof timings]} · ${displayDate(fields.issue)}` : "",
        ...posts.map((post) => `${postNames[post]} (${post}) — ${postAmount(estimate.posts[post])}`),
        total === undefined ? "" : `Total estimé — ${money(total)}`,
        `Barème ${publication.id}`,
      ].filter(Boolean).join("\n");
    }
    try {
      await window.navigator.clipboard.writeText(payload);
      setCopy({ hash, message: kind === "link" ? "Lien copié." : "Résultat copié." });
    } catch {
      setCopy({ hash, message: kind === "link" ? "Sélectionnez le lien pour le copier." : "Sélectionnez le résultat pour le copier.", fallback: payload });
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
          {conflicts.length ? (
            <p role="status" className={styles.notice}>Le lien contient des valeurs contradictoires. Renseignez à nouveau les champs signalés ({conflicts.map((field) => conflictLabels[field]).join(", ")}).</p>
          ) : null}
          <div className={styles.field}>
            <label htmlFor="registration-scope">Votre situation</label>
            <p id="registration-scope-help">Vous êtes un particulier. Vous achetez une voiture VP d’occasion déjà immatriculée en France comme voiture de tourisme. Votre démarche est un changement de titulaire ordinaire, sans transformation ni régime particulier. La carte grise sera envoyée en métropole.</p>
            <select id="registration-scope" aria-invalid={conflicts.includes("scope") || undefined} aria-describedby="registration-scope-help" value={fields.scope} onChange={(e) => update("scope", e.target.value)}>
              <Options values={scopes} />
            </select>
          </div>
          {!excluded ? (
            <div className={styles.fields}>
              <div className={styles.field}>
                <label htmlFor="registration-title-type">Titre et démarche</label>
                <select id="registration-title-type" aria-invalid={conflicts.includes("title") || undefined} value={fields.title} onChange={(e) => update("title", e.target.value)}>
                  <Options values={titles} />
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="registration-territory">{titleNeedsCpi ? "Région où la demande du CPI est adressée" : fields.title ? "Région de votre domicile habituel" : "Région compétente"}</label>
                <select id="registration-territory" aria-invalid={conflicts.includes("region") || undefined} disabled={!fields.title} value={fields.region} onChange={(e) => update("region", e.target.value)}>
                  <Options values={regions} />
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="registration-power">Puissance fiscale (P.6)</label>
                <input id="registration-power" type="number" inputMode="numeric" min="1" step="1" placeholder="En CV" value={fields.power} onChange={(e) => update("power", e.target.value)}
                  aria-invalid={conflicts.includes("power") || undefined} aria-describedby={needsPowerConfirmation(fields.power) ? "registration-power-help" : undefined} />
                {needsPowerConfirmation(fields.power) ? (
                  <>
                    <p id="registration-power-help">{powerConfirmationMessage}</p>
                    <label className={styles.checkbox}>
                      <input type="checkbox" checked={powerConfirmed} onChange={(e) => setPowerConfirmation(e.target.checked)} />
                      <span>Je confirme la puissance indiquée en P.6.</span>
                    </label>
                  </>
                ) : null}
              </div>
              <div className={styles.field}>
                <label htmlFor="registration-energy">Énergie (P.3)</label>
                <select id="registration-energy" aria-invalid={conflicts.includes("energy") || undefined} value={fields.energy} onChange={(e) => update("energy", e.target.value)}>
                  <Options values={energies} />
                </select>
              </div>
              <DateField id="registration-first" label="Première immatriculation (B)" value={fields.first}
                onChange={(value) => update("first", value)} invalid={conflicts.includes("first")} />
              <div className={styles.field}>
                <label htmlFor="registration-timing">Type de date</label>
                <select id="registration-timing" aria-invalid={conflicts.includes("timing") || undefined} value={fields.timing} onChange={(e) => update("timing", e.target.value)}>
                  <Options values={timings} />
                </select>
              </div>
              <DateField id="registration-issue"
                label={fields.timing === "payment" ? "Date du paiement rattaché au titre" : titleNeedsCpi ? "Date de délivrance du CPI taxable" : "Date de délivrance du titre taxable"}
                value={fields.issue} onChange={(value) => update("issue", value)} invalid={conflicts.includes("issue")}
                hint="La date de vente ne détermine pas le tarif." />
              <details className={styles.optional} open={fields.shipping || conflicts.includes("shipping") ? true : undefined}>
                <summary>Préciser la date d’envoi</summary>
                <DateField id="registration-shipping" label="Envoi du titre définitif (facultatif)" value={fields.shipping}
                  onChange={(value) => update("shipping", value)} invalid={conflicts.includes("shipping")} />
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
              {posts.map((code) => {
                const post = estimate.posts[code];
                const explanation = code === "Y1" && "reason" in post && post.reason === "power-unknown" && confirmPower
                  ? powerConfirmationMessage : undefined;
                return <PostDetails code={code} key={code} post={post} explanation={explanation} />;
              })}
              {estimate.scope === "confirmed" ? (
                <p className={styles.muted}>Y2, malus CO₂ et masse, et taxes annuelles des sociétés ne s’appliquent pas à cette mutation ordinaire d’une voiture particulière déjà immatriculée en France.</p>
              ) : null}
              {estimate.scope === "confirmed" && posts.some((post) => estimate.posts[post].status === "calculated") ? (
                <div className={styles.actions}>
                  <button type="button" className={styles.secondary} onClick={() => copyResult("result")}>Copier le résultat</button>
                  {!conflicts.length ? <button type="button" className={styles.secondary} onClick={() => copyResult("link")}>Copier le lien</button> : null}
                </div>
              ) : null}
              <span role="status">{currentCopy?.message}</span>
              {currentCopy?.fallback ? (
                <textarea className={styles.fallback} aria-label="Texte à copier" readOnly value={currentCopy.fallback} onFocus={(event) => event.target.select()} />
              ) : null}
            </>
          ) : <p className={styles.muted}>{incomplete}</p>}
        </section>
      </div>
    </section>
  );
}
