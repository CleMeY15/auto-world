import type { GetServerSideProps } from "next";
import Head from "next/head";

import { demoBackendOrigin, resolveDemoBackendMode } from "../../../../demo/backend";
import { parseDemoHttpOutcomeV2, parsePublicListingId } from "../../../../demo/protocol";
import { readDemoBackendText } from "../../../../demo/proxy";
import { providerLabels, reportFixtureVersion, reportsForListing } from "../../../../demo/vehicle-reports";

import { ProductWordmark } from "../../../../app/product-wordmark";
import { OtherReportLink, RetryReport, ReturnToListing, SkipToReport } from "../../../../app/demo/rapports/report-links";

import NotFound from "../../../../app/not-found";
import { PrivateSession } from "../../../../app/private-session";

type Report = ReturnType<typeof reportsForListing>[number];
type Reader =
  | { kind: "missing" }
  | { kind: "unavailable"; listingId: string }
  | { kind: "available"; report: Report; otherReports: { href: string; provider: string }[] };

export const getServerSideProps: GetServerSideProps<{ reader: Reader }> = async ({ params, res }) => {
  res.setHeader("Cache-Control", "private, no-store");
  const missing = () => {
    res.statusCode = 404;
    return { props: { reader: { kind: "missing" as const } } };
  };
  const id = parsePublicListingId(params?.listingId);
  if (resolveDemoBackendMode() !== "offline" || !id) return missing();
  const reports = reportsForListing(id);
  const report = reports.find(item => item.id === params?.documentId);
  if (!report) return missing();

  const signal = AbortSignal.timeout(7_000);
  let outcome;
  try {
    const response = await fetch(`${demoBackendOrigin("offline")}/v2/demo/listings/${id}`, {
      cache: "no-store", redirect: "error", signal,
    });
    const source = await readDemoBackendText(response, signal);
    outcome = parseDemoHttpOutcomeV2(source, response.status, new Date().toISOString(), id);
  } catch {
    // No validated corpus response. Render the same recovery as an unreadable envelope.
  }
  if (!outcome?.ok) {
    if (outcome?.code === "not_found") return missing();
    res.statusCode = 503;
    return { props: { reader: { kind: "unavailable", listingId: id } } };
  }
  if (outcome.data.fixtureVersion !== reportFixtureVersion) return missing();

  const otherReports = reports.filter(item => item.id !== report.id)
    .map(item => ({ href: item.href, provider: providerLabels[item.provider] }));
  return { props: { reader: { kind: "available", report, otherReports } } };
};

function ReportContent({ reader }: { reader: Extract<Reader, { kind: "available" }> }) {
  const { report, otherReports } = reader;
  return <>
    <article>
      <p className="report-vehicle">{report.vehicle}</p>
      <h1>Exemple de rapport {providerLabels[report.provider]}</h1>
      <p>Simulation créée par AutoFindex. Toutes les données de ce document sont fictives.</p>
      <h2>Observation du véhicule</h2>
      <p>{report.observation}</p>
      <p className="report-source">Provenance déclarée dans le scénario · {report.suppliedBy === "titulaire" ? "Titulaire de la carte grise" : "Vendeur"}</p>
    </article>
    {otherReports.length > 0 && (
      <nav aria-labelledby="other-reports-title">
        <h2 id="other-reports-title">{otherReports.length === 1 ? "Autre rapport de l’annonce" : "Autres rapports de l’annonce"}</h2>
        <div className="site-tools">
          {otherReports.map((item) => (
            <OtherReportLink key={item.href} href={item.href} provider={item.provider} />
          ))}
        </div>
      </nav>
    )}
  </>;
}

export default function ExampleReportPage({ reader }: { reader: Reader }) {
  const title = reader.kind === "unavailable" ? "Rapport temporairement indisponible"
    : reader.kind === "missing" ? "Page introuvable" : "Document d’exemple";
  return <>
    <Head>
      <title>{title} · AutoFindex</title>
      <meta name="robots" content="noindex, nofollow" />
    </Head>
    {reader.kind === "missing" ? <NotFound /> : <>
      <SkipToReport />
      <header className="site-container site-header">
        <ProductWordmark />
        <ReturnToListing listingId={reader.kind === "available" ? reader.report.listingId : reader.listingId} />
      </header>
      <main id="rapport" data-aw-default-theme="dark" tabIndex={-1} className="site-container report-reader">
        {reader.kind === "available" ? <ReportContent reader={reader} /> : <article>
          <h1>{title}</h1>
          <p>Le rapport d’exemple ne peut pas être chargé pour le moment.</p>
          <RetryReport />
        </article>}
      </main>
    </>}
    {process.env.NEXT_PUBLIC_PRIVATE_WEB === "1" && <PrivateSession />}
  </>;
}
