"use client";

import { Banner, Button } from "@auto-world/design-system/primitives";
import type { ExtractedField, ListingAnalysisV1, ListingFieldName } from "@auto-world/listing-parser";
import { useMemo, useState } from "react";

import { runAnalysis } from "../../analyser/analysis";
import { comparisonRows, type BroughtComparisonRowId, type BroughtComparisonStatus } from "../../analyser/comparison";
import { COUNTRY_LABELS, FIELD_LABELS, formatFieldValue, sourceHost, vehicleTitle } from "../../analyser/copy";
import { BROUGHT_LISTINGS_LIMIT, type BroughtListing, type BroughtSnapshot } from "../../analyser/store";

const ROW_LABELS: Readonly<Record<BroughtComparisonRowId, string>> = {
  make: FIELD_LABELS.make,
  model: FIELD_LABELS.model,
  registration: FIELD_LABELS.registration,
  mileage: FIELD_LABELS.mileage,
  price: FIELD_LABELS.price,
  fuel: FIELD_LABELS.fuel,
  gearbox: FIELD_LABELS.gearbox,
  power: FIELD_LABELS.power,
  body: FIELD_LABELS.body,
  location: "Localisation",
  checks: "Points à vérifier",
};

const STATUS_LABELS: Readonly<Record<BroughtComparisonStatus, string>> = {
  same: "Identique",
  different: "Différent",
  incomplete: "Incomplet",
  incompatible: "Non comparable",
  insufficient: "Une seule annonce",
};

const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function Cell({ analysis, row }: { readonly analysis: ListingAnalysisV1; readonly row: BroughtComparisonRowId }) {
  if (row === "checks") {
    const count = analysis.checks.length;
    return <span>{count === 0 ? "Aucun" : `${count} ${count === 1 ? "point" : "points"}`}</span>;
  }
  if (row === "location") {
    const parts = [analysis.fields.country ? COUNTRY_LABELS[analysis.fields.country.value] : undefined, analysis.fields.postalCode?.value].filter(Boolean);
    return parts.length === 0 ? <span className="comparison-unknown">Non précisé</span> : <span>{parts.join(" · ")}</span>;
  }
  const field = analysis.fields[row as ListingFieldName] as ExtractedField<ListingFieldName> | undefined;
  if (field === undefined) return <span className="comparison-unknown">Non précisé</span>;
  return (
    <>
      <span>{formatFieldValue(field)}</span>
      {field.origin !== "declared" ? <span className="comparison-meta">{field.origin === "confirmed" ? "Confirmé par vous" : "Corrigé par vous"}</span> : null}
    </>
  );
}

export function BroughtComparison({ snapshot, onOpen, onRemove, onReset, notice }: {
  readonly snapshot: BroughtSnapshot;
  readonly onOpen: (listing: BroughtListing) => void;
  readonly onRemove: (listing: BroughtListing, position: number) => void;
  readonly notice?: string | undefined;
  readonly onReset: () => void;
}) {
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const { reference } = snapshot;
  const entries = useMemo(() => reference === undefined ? [] : snapshot.listings.flatMap((listing) => {
    const result = runAnalysis(listing.text, reference, listing.corrections);
    return result.status === "analyzed" ? [{ listing, analysis: result.analysis }] : [];
  }), [snapshot.listings, reference]);
  const rows = comparisonRows(entries.map((entry) => entry.analysis));
  const filterActive = differencesOnly && entries.length >= 2;
  const visibleRows = filterActive ? rows.filter((row) => row.status !== "same") : rows;

  return (
    <section id="comparaison" className="comparison" aria-labelledby="comparison-title">
      <div className="comparison-heading">
        <h2 id="comparison-title" tabIndex={-1}>Ma comparaison</h2>
        <p className="comparison-count">
          {snapshot.status === "unhydrated" ? "Lecture…" : `${entries.length} sur ${BROUGHT_LISTINGS_LIMIT} annonces`}
          {snapshot.status === "saved" ? " · conservées dans ce navigateur" : null}
        </p>
      </div>
      {notice ? <Banner tone="warning">{notice}</Banner> : null}
      {snapshot.failure && snapshot.status !== "session" && !notice ? (
        <Banner tone="warning">La dernière modification n’a pas été enregistrée. Réessayez.</Banner>
      ) : null}
      {snapshot.status === "session" ? (
        <Banner tone="warning">
          {snapshot.failure === "quota"
            ? "Le stockage de ce navigateur est plein. La comparaison reste disponible sur cette page, mais sera perdue à sa fermeture."
            : "Ce navigateur refuse l’enregistrement. La comparaison reste disponible sur cette page, mais sera perdue à sa fermeture."}
        </Banner>
      ) : null}
      {snapshot.status === "future" ? (
        <Banner tone="info">Votre comparaison a été enregistrée par une version plus récente d’AutoFindex. Elle n’est pas modifiée ici ; les ajouts de cette page ne seront pas conservés.</Banner>
      ) : null}
      {snapshot.status === "corrupt" ? (
        <div className="comparison-corrupt">
          <Banner tone="danger">La comparaison enregistrée dans ce navigateur est illisible. Vous pouvez la réinitialiser pour en commencer une nouvelle.</Banner>
          <Button variant="secondary" onClick={() => { if (window.confirm("Effacer la comparaison illisible de ce navigateur ?")) onReset(); }}>Réinitialiser la comparaison</Button>
        </div>
      ) : null}
      {entries.length === 0 ? (
        snapshot.status === "unhydrated" ? null : <p className="comparison-empty">Ajoutez jusqu’à trois annonces analysées pour comparer leurs caractéristiques côte à côte. Chacune reste marquée « apportée par vous ».</p>
      ) : (
        <>
          <div className="comparison-tools">
            <label className="comparison-filter">
              <input type="checkbox" checked={filterActive} disabled={entries.length < 2} onChange={(event) => setDifferencesOnly(event.target.checked)} aria-describedby="comparison-filter-help" />
              <span>Différences uniquement</span>
            </label>
            <p className="comparison-meta" id="comparison-filter-help">Les valeurs incomplètes restent visibles. Une ressemblance ne prouve pas qu’il s’agit du même véhicule.</p>
          </div>
          {entries.length < 2 ? <p className="comparison-meta">Ajoutez une seconde annonce pour voir les ressemblances et les différences.</p> : null}
          <div className="comparison-scroll" role="region" aria-labelledby="comparison-title" tabIndex={0}>
            <table className="comparison-table" data-comparison-count={entries.length}>
              <thead>
                <tr>
                  <th scope="col">Caractéristique</th>
                  {entries.map(({ listing, analysis }, position) => {
                    const host = sourceHost(listing.sourceUrl);
                    return (
                      <th scope="col" key={listing.id} data-listing={listing.id}>
                        <span className="comparison-column-title">Annonce {position + 1}</span>
                        <span className="analysis-badge">Apportée par vous</span>
                        <span className="comparison-vehicle">{vehicleTitle(analysis) ?? "Véhicule non identifié"}</span>
                        <span className="comparison-meta">
                          Ajoutée le <time dateTime={listing.addedAt}>{shortDate.format(new Date(listing.addedAt))}</time>
                          {host ? ` · ${host}` : null}
                        </span>
                        <span className="comparison-actions">
                          <button type="button" className="analysis-edit" onClick={() => onOpen(listing)} aria-label={`Ouvrir la fiche de l’annonce ${position + 1}`}>Ouvrir la fiche</button>
                          <button type="button" className="analysis-edit" id={`comparison-remove-${listing.id}`} onClick={() => onRemove(listing, position)} aria-label={`Retirer l’annonce ${position + 1} de la comparaison`}>Retirer</button>
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.id} data-row={row.id} data-status={row.status}>
                    <th scope="row">
                      <span>{ROW_LABELS[row.id]}</span>
                      {entries.length >= 2 ? <span className={`comparison-status comparison-status--${row.status}`}>{STATUS_LABELS[row.status]}</span> : null}
                    </th>
                    {entries.map(({ listing, analysis }) => <td key={listing.id}><Cell analysis={analysis} row={row.id} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visibleRows.length === 0 ? <p className="comparison-meta">Aucune différence entre les valeurs renseignées. Décochez « Différences uniquement » pour tout revoir.</p> : null}
        </>
      )}
    </section>
  );
}
