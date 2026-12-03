import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { listingCopilotEnabled } from "../../analyser/flag";
import { resolveDemoBackendMode } from "../../demo/backend";
import { ProductWordmark } from "../product-wordmark";
import { AnalyserApp } from "./analyser-app";
import "./analyser.css";

export const metadata: Metadata = {
  title: "Analyser une annonce — AutoFindex",
  description: "Collez le texte d’une annonce automobile : ce qu’elle déclare, ce qu’elle ne précise pas, ce qu’il faut vérifier et demander au vendeur.",
  referrer: "no-referrer",
};

export default async function AnalyserPage() {
  await connection();
  if (!listingCopilotEnabled()) notFound();
  const demoEnabled = resolveDemoBackendMode() !== "disabled";
  return (
    <>
      <a className="site-skip" href="#main">Aller au contenu</a>
      <header className="site-header site-container">
        <ProductWordmark />
        <nav className="site-tools" aria-label="Navigation principale">
          {demoEnabled ? <a className="site-nav" href="/demo">Recherche démo</a> : null}
          <a className="site-nav" href="#comparaison">Ma comparaison</a>
        </nav>
      </header>
      <main className="site-container analyser" id="main" tabIndex={-1}>
        <header className="analyser-intro">
          <h1>Analyser une annonce</h1>
          <p>Collez le texte d’une annonce trouvée sur n’importe quel site. Vous voyez ce qu’elle déclare, ce qu’elle ne précise pas, ce qui mérite une vérification et ce qu’il faut demander au vendeur.</p>
        </header>
        <noscript>
          <p className="analyser-noscript">L’analyse se fait entièrement dans votre navigateur et nécessite JavaScript. Aucun texte n’est envoyé à AutoFindex.</p>
        </noscript>
        <AnalyserApp />
      </main>
      <footer className="site-footer site-container">
        AutoFindex · Analyse déterministe faite sur votre appareil. Les valeurs sont celles de l’annonce, non vérifiées.
        <nav className="site-tools" aria-label="Outils">
          <a className="site-nav" href="/historique-vehicule">Historique du véhicule</a>
          <a className="site-nav" href="/importation">Dossier d’importation</a>
          <a className="site-nav" href="/carte-grise">Carte grise</a>
        </nav>
      </footer>
    </>
  );
}
