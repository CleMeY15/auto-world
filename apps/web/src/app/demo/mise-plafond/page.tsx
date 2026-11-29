import { notFound } from "next/navigation";
import { connection } from "next/server";

import { resolveDemoBackendMode } from "../../../demo/backend";
import { lot } from "../../../demo/bid-budget";
import { ProductWordmark } from "../../product-wordmark";
import { BidCalculator } from "./calculator";
import "../../guide.css";
import "./budget.css";

export const metadata = { title: "Mise plafond · Démonstration AutoFindex" };

export default async function BidBudgetPage() {
  await connection();
  if (resolveDemoBackendMode() === "disabled") notFound();
  return <>
    <a className="site-skip" href="#main">Aller au contenu</a>
    <header className="site-header site-container guide-header">
      <ProductWordmark />
      <a className="site-nav" href="/demo">Retour à la démo</a>
    </header>
    <main id="main" tabIndex={-1} className="site-container guide">
      <header className="bid-intro">
        <p className="guide-muted">Lot fictif {lot.version}</p>
        <h1>Calculer ma mise plafond</h1>
        <p>Votre budget en euros couvre l’achat, la livraison et l’immatriculation en France. Retrouvez la mise maximale en dollars.</p>
      </header>
      <p className="bid-static-note">Exemple pour un budget de 10 000 EUR et 550 EUR de frais. Activez JavaScript pour modifier les montants.</p>
      <BidCalculator />
    </main>
  </>;
}
