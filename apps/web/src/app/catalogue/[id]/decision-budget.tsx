"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { Button, Field } from "@auto-world/design-system";
import { budgetIdentity, budgetSummary, emptyBudget, estimatePosts, formatBudgetEuros, parseEstimate } from "../../../catalogue/decision-budget";
import { useFavorites } from "../favorites";
import { sessionMatches } from "../../../catalogue/session-receipt";

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function DecisionBudget({ id, price }: { id: string; price: number | null }) {
  const { scope } = useFavorites();
  return <BudgetEditor key={budgetIdentity(id, price, scope)} price={price} scope={scope} />;
}
function BudgetEditor({ price, scope }: { price: number | null; scope: string | null }) {
  const [access, setAccess] = useState<"ready" | "suspended" | "checking" | "unavailable">("ready");
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady) && Boolean(scope) && access === "ready";
  const [draft, setDraft] = useState(emptyBudget);
  const [notice, setNotice] = useState("");
  const prefix = useId();
  const summary = budgetSummary(price, draft);
  useEffect(() => {
    let active = true;
    let epoch = 0;
    let needsConfirmation = false;
    let windowBlurred = false;
    // Visible windows can exchange focus without a visibilitychange. Clear drafts
    // on either boundary and require a fresh session receipt before editing again.
    const suspend = () => {
      epoch++;
      needsConfirmation = true;
      setAccess("suspended");
      setDraft(emptyBudget());
      setNotice("Estimations effacées après avoir quitté la fiche, l’onglet ou la fenêtre.");
    };
    const confirm = async () => {
      if (!needsConfirmation || !scope || document.hidden || windowBlurred) return;
      const current = ++epoch;
      setAccess("checking");
      try {
        const matches = await sessionMatches(scope);
        if (!active || current !== epoch || document.hidden || windowBlurred) return;
        if (!matches) {
          document.documentElement.style.visibility = "hidden";
          window.location.reload();
          return;
        }
        needsConfirmation = false;
        setAccess("ready");
      } catch {
        if (active && current === epoch) setAccess("unavailable");
      }
    };
    const visibility = () => { if (document.hidden) suspend(); else void confirm(); };
    const blur = () => { windowBlurred = true; suspend(); };
    const focus = () => { windowBlurred = false; void confirm(); };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        if (document.hasFocus()) windowBlurred = false;
        void confirm();
      }
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", restore);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", restore);
    };
  }, [scope]);
  return <section className="decision-budget" aria-labelledby={prefix + "-title"}>
    <h2 id={prefix + "-title"}>Préparer mon budget</h2>
    <p>Destination France · Pays de vente inconnu · Origine douanière inconnue.</p>
    <dl className="catalogue-facts decision-totals" aria-live="polite" aria-atomic="true">
      <div><dt>Sous-total publié · prix source</dt><dd>{summary.published === null ? "Inconnu" : formatBudgetEuros(summary.published)}</dd></div>
      <div><dt>Sous-total de vos estimations</dt><dd>{summary.invalidCount ? "À corriger" : summary.estimated === null ? "Aucune estimation" : formatBudgetEuros(summary.estimated)}</dd></div>
      <div><dt>Postes sur les 7 à préparer</dt><dd>{summary.unknownCount} inconnu{summary.unknownCount > 1 ? "s" : ""}{summary.invalidCount > 0 ? ` · ${summary.invalidCount} à corriger` : ""}</dd></div>
    </dl>
    <p>Ce budget préparatoire n’est pas un coût rendu complet. Vos estimations ne sont ni des frais confirmés ni un calcul fiscal, même si tous les postes sont renseignés.</p>
    <details className="decision-estimates">
      <summary>Renseigner mes estimations facultatives</summary>
      <p id={prefix + "-hint"}>Montants en EUR, de 0 à 9 999 999,99 par poste. Virgule ou point, sans espaces, deux décimales au maximum. Laissez vide si inconnu ; saisissez 0 seulement si vous l’estimez nul.</p>
      <p>Les saisies restent en mémoire sur cette fiche. Elles s’effacent au changement d’offre, de prix ou de session, au rechargement et lorsque vous quittez l’onglet ou la fenêtre. La saisie fonctionne hors connexion tant que vous restez sur la fiche ; les montants publiés ne sont pas actualisés.</p>
      <p className="decision-ready" role="status">{ready ? "Saisie disponible · rien n’est enregistré ni envoyé." : access === "checking" ? "Vérification de la session…" : access === "unavailable" ? "Session impossible à vérifier. Reconnectez-vous au réseau puis rechargez la fiche." : access === "suspended" ? "Revenez dans cette fenêtre pour reprendre la saisie." : "Saisie disponible après activation de JavaScript dans une session membre."}</p>
      {access === "unavailable" && <Button variant="secondary" onClick={() => window.location.reload()}>Recharger la fiche</Button>}
      <div className="decision-fields">
        {estimatePosts.map(post => {
          const amount = parseEstimate(draft[post.id]);
          return <Field key={post.id} id={prefix + "-" + post.id} label={post.label + " (EUR)"}
            hint={amount.kind === "estimated" ? "Estimé par vous" : "Inconnu tant que non renseigné"}
            error={amount.kind === "invalid" ? "Saisissez un montant de 0 à 9 999 999,99, avec deux décimales au maximum, sans espaces ni signe." : undefined}
            // Keep the input cap above the valid grammar length: pasting an oversized
            // value must remain invalid rather than truncate to an accepted amount.
            type="text" inputMode="decimal" autoComplete="off" maxLength={64} disabled={!ready}
            value={draft[post.id]} onChange={event => {
              const value = event.target.value;
              setDraft(current => ({ ...current, [post.id]: value })); setNotice("");
            }} />;
        })}
      </div>
      <Button variant="secondary" disabled={!ready} onClick={() => { setDraft(emptyBudget()); setNotice("Estimations effacées. Le prix source est conservé."); }}>Effacer mes estimations</Button>
    </details>
    <p role="status">{notice}</p>
    <a className="site-nav" href="/importation" target="_blank" rel="noopener noreferrer">
      Dossier d’importation · Voiture d’occasion immatriculée en Allemagne → France (nouvel onglet)
    </a>
  </section>;
}
