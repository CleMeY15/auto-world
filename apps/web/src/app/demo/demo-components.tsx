import Image from "next/image";
import type { ReactNode } from "react";
import { Banner, BookmarkIcon, Button, Card, ChevronLeftIcon, Skeleton } from "@auto-world/design-system/primitives";
import type { DemoCatalogResponseV2, DemoResultV2, DemoSearchQueryV2, DemoSearchQueryV3 } from "@auto-world/demo-search-contract";
import launchScene from "../../../../../infra/private-web/launch/launch.webp";
import { resolveDescription } from "../../demo/catalog";
import { formatExactNumber, formatObservedPrice } from "../../demo/observation-history";
import type { SearchCriterion } from "../../demo/search-refinement";
import { ObservationHistory } from "./history-components";

export function SyntheticDisclosure({ persistent = false }: { readonly persistent?: boolean }) {
  return <p className="demo-disclosure">{persistent ? "Prototype local persistant sur données entièrement synthétiques. Aucun véhicule à vendre." : "Données entièrement synthétiques. Aucun véhicule à vendre."}</p>;
}

export function SearchScene() {
  return (
    <div aria-hidden="true" className="demo-search-scene">
      <Image alt="" src={launchScene} unoptimized />
    </div>
  );
}

export function DemoPhotoPlaceholder() {
  return (
    <p className="demo-photo-placeholder">
      <svg aria-hidden="true" className="aw-icon" fill="none" viewBox="0 0 24 24">
        <path d="M3 7h4l2-3h6l2 3h4v13H3z" />
        <circle cx="12" cy="13" r="3.5" />
      </svg>
      Aucune photo pour cette publication synthétique.
    </p>
  );
}

export function formatPrice(result: DemoResultV2) {
  if (result.price.status === "unavailable") return "Prix non disponible";
  return formatObservedPrice(result.price.value);
}

export function formatMileage(result: DemoResultV2) {
  if (result.mileage.status === "unavailable") return "Kilométrage non disponible";
  return `${formatExactNumber(result.mileage.value.amount)} ${result.mileage.value.unit}`;
}

export function availabilityLabel(value: DemoResultV2["availability"]) {
  if (value === "active") return "Publication active";
  if (value === "withdrawn") return "Publication retirée";
  if (value === "deleted") return "Publication supprimée";
  return "Publication introuvable";
}

export function DescriptionSummary({ result, catalog }: { readonly result: DemoResultV2; readonly catalog?: DemoCatalogResponseV2 }) {
  if (result.description.status === "unavailable") return <p className="demo-description-unavailable">Description synthétique non disponible.</p>;
  const resolved = resolveDescription(catalog, result.description.value);
  if (resolved === undefined) return <p className="demo-description-unavailable">Libellés synthétiques indisponibles. Les identifiants bruts ne sont jamais affichés.</p>;
  return (
    <div className="demo-description">
      <h2>{resolved.makeLabel} · {resolved.modelLabel}</h2>
      <p>Première immatriculation fictive : {resolved.firstRegistrationYear}</p>
      <p className="demo-provenance">Déclaration issue d’une fixture synthétique, non vérifiée comme fait automobile.</p>
    </div>
  );
}

export function ResultSummary({ result, catalog }: { readonly result: DemoResultV2; readonly catalog?: DemoCatalogResponseV2 }) {
  return (
    <>
      <DescriptionSummary result={result} catalog={catalog} />
      <dl className="demo-facts">
        <div><dt>Prix observé</dt><dd>{formatPrice(result)}</dd></div>
        <div><dt>Kilométrage observé</dt><dd>{formatMileage(result)}</dd></div>
      </dl>
    </>
  );
}

export function ActiveCriteria({ query, catalog, busy = false, canRemove, onRemove }: {
  readonly query?: DemoSearchQueryV2 | DemoSearchQueryV3;
  readonly catalog?: DemoCatalogResponseV2;
  readonly busy?: boolean;
  readonly canRemove?: (criterion: SearchCriterion) => boolean;
  readonly onRemove?: (criterion: SearchCriterion) => void;
}) {
  if (query === undefined) return null;
  const criteria: { readonly key: SearchCriterion; readonly label: string; readonly summary: string; readonly action: string }[] = [];
  const make = catalog?.taxonomyRelease.makes.find((item) => item.makeId === query.makeId);
  const model = catalog?.taxonomyRelease.models.find((item) => item.makeId === query.makeId && item.modelId === query.modelId);
  if (query.schemaVersion === 3 && query.text !== undefined) criteria.push({ key: "text", label: "Mots", summary: `Mots : ${query.text}`, action: `Retirer les mots « ${query.text} »` });
  if (query.makeId !== undefined) criteria.push({ key: "makeId", label: "Marque", summary: make?.primaryName.value ?? "Marque : libellé indisponible", action: query.modelId === undefined ? "Retirer la marque" : "Retirer la marque et le modèle" });
  if (query.modelId !== undefined) criteria.push({ key: "modelId", label: "Modèle", summary: model?.primaryName.value ?? "Modèle : libellé indisponible", action: "Retirer le modèle" });
  if (query.firstRegistrationYear !== undefined) criteria.push({ key: "firstRegistrationYear", label: "Année", summary: `Première immatriculation fictive : ${query.firstRegistrationYear}`, action: "Retirer l’année de première immatriculation fictive" });
  if (query.priceMaxMinor !== undefined) {
    const budget = formatObservedPrice({ amountMinor: query.priceMaxMinor, currency: "EUR" });
    criteria.push({ key: "priceMaxMinor", label: "Budget", summary: `Budget ≤ ${budget}`, action: "Retirer le budget maximum" });
  }
  if (query.mileageMaxKm !== undefined) {
    // The exact formatter falls back to a JS decimal when Intl would lose precision.
    const mileage = formatExactNumber(query.mileageMaxKm).replace(".", ",");
    criteria.push({ key: "mileageMaxKm", label: "Kilométrage", summary: `Kilométrage ≤ ${mileage} km`, action: "Retirer le kilométrage maximum" });
  }
  const unavailable = !busy && canRemove !== undefined && criteria.some(({ key }) => !canRemove(key));
  return (
    <div className="demo-active-criteria">
      <p className="demo-field-hint" id="demo-active-criteria-summary">Critères appliqués : {criteria.length === 0 ? "aucun filtre" : criteria.map(({ summary }) => summary).join(" · ")}.</p>
      {onRemove !== undefined && criteria.length > 0 ? (
        <ul aria-label="Ajuster les critères appliqués" className="demo-criteria-actions">
          {criteria.map(({ key, label, action }) => (
            <li key={key}>
              <Button
                id={`demo-remove-${key}`}
                type="button"
                variant="secondary"
                aria-label={action}
                disabled={busy || canRemove?.(key) === false}
                onClick={() => onRemove(key)}
              >
                {label}<span aria-hidden="true">×</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {busy ? <p className="demo-field-hint">Les critères pourront être ajustés après la lecture en cours.</p> : null}
      {unavailable ? <p className="demo-field-hint">Certains critères ne peuvent pas être ajustés tant que les libellés appliqués ne correspondent pas au catalogue actuel.</p> : null}
    </div>
  );
}

export function ResultCard({ index, result, catalog, saved, selectedForComparison, comparisonDisabled, detailDisabled, onOpen, onToggleSaved, onToggleComparison }: {
  readonly index: number;
  readonly result: DemoResultV2;
  readonly saved: boolean;
  readonly selectedForComparison: boolean;
  readonly comparisonDisabled: boolean;
  readonly detailDisabled: boolean;
  readonly onOpen: () => void;
  readonly onToggleSaved: () => void;
  readonly onToggleComparison: () => void;
  readonly catalog?: DemoCatalogResponseV2;
}) {
  return (
    <Card className="demo-result-card">
      <div className="demo-result-copy">
        <div className="demo-result-meta">
          <p className="demo-result-number">Publication synthétique {String(index + 1).padStart(2, "0")}</p>
          <p className="demo-status">{availabilityLabel(result.availability)}</p>
        </div>
        <ResultSummary result={result} catalog={catalog} />
      </div>
      <div className="demo-card-actions">
        <Button id={`demo-result-open-${index}`} disabled={detailDisabled} onClick={onOpen}>Voir le détail</Button>
        <Button
          id={`demo-result-compare-${index}`}
          variant="secondary"
          aria-pressed={selectedForComparison}
          aria-label={`${selectedForComparison ? "Retirer de la comparaison" : "Comparer"} — Publication synthétique ${String(index + 1).padStart(2, "0")}`}
          disabled={comparisonDisabled}
          onClick={onToggleComparison}
        >
          {selectedForComparison ? "Retirer" : "Comparer"}
        </Button>
        <Button variant="secondary" onClick={onToggleSaved} aria-pressed={saved}>
          <BookmarkIcon />{saved ? "Retirer des favoris" : "Ajouter aux favoris"}
        </Button>
      </div>
    </Card>
  );
}

export function EvidenceDetails({ result, catalog }: { readonly result: DemoResultV2; readonly catalog?: DemoCatalogResponseV2 }) {
  return (
    <section aria-labelledby="evidence-title" className="demo-evidence">
      <ObservationHistory result={result} />
      <DescriptionEvidenceDetails result={result} catalog={catalog} />
    </section>
  );
}

function DescriptionEvidenceDetails({ result, catalog }: { readonly result: DemoResultV2; readonly catalog?: DemoCatalogResponseV2 }) {
  if (result.descriptionEvidence.length === 0) return <div className="demo-description-history"><h2>Déclarations synthétiques</h2><p>Aucune déclaration de description n’est disponible.</p></div>;
  const resolved = result.descriptionEvidence.map((item) => ({ item, value: resolveDescription(catalog, item.value) }));
  const comparable = result.descriptionEvidence.map(({ value }) => JSON.stringify([value.makeId, value.modelId, value.firstRegistrationYear]));
  const contradictory = new Set(comparable).size > 1;
  return (
    <section aria-labelledby="description-evidence-title" className="demo-description-history">
      <div className="demo-section-heading"><div><h2 id="description-evidence-title">Déclarations synthétiques</h2><p>Historique séparé des observations de prix et de kilométrage.</p></div></div>
      {contradictory ? <p>Plusieurs déclarations synthétiques existent dans cet historique. Elles restent affichées séparément.</p> : null}
      {resolved.some((entry) => entry.value === undefined) ? <p>Certains libellés ne peuvent pas être reliés au catalogue validé.</p> : null}
      <ol className="demo-evidence-list">
        {[...resolved].reverse().map(({ item, value }, index) => (
          <li key={item.evidenceId}>
            <strong>Déclaration synthétique {index + 1}</strong>
            <span>{value ? `${value.makeLabel} · ${value.modelLabel}` : "Libellés indisponibles"}</span>
            {value ? <span>Première immatriculation fictive : {value.firstRegistrationYear}</span> : null}
            <span>Déclaré le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.capturedAt))}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function ScreenHeader({ title, description, backLabel, onBack, action }: {
  readonly title: string;
  readonly description?: string;
  readonly backLabel?: string;
  readonly onBack?: () => void;
  readonly action?: ReactNode;
}) {
  return (
    <div className="demo-screen-heading">
      {onBack && backLabel ? <Button className="demo-back" variant="secondary" onClick={onBack}><ChevronLeftIcon />{backLabel}</Button> : null}
      <div className="demo-heading-row">
        <div><h1 id="demo-screen-title" tabIndex={-1}>{title}</h1>{description ? <p>{description}</p> : null}</div>
        {action}
      </div>
    </div>
  );
}

export function LoadingResults({ label = "Chargement des publications synthétiques…" }: { readonly label?: string }) {
  return (
    <div aria-busy="true" aria-live="polite" className="demo-loading">
      <p>{label}</p>
      {[0, 1].map((item) => <Card className="demo-loading-card" key={item}><Skeleton className="demo-skeleton-title" /><Skeleton /><Skeleton className="demo-skeleton-short" /></Card>)}
    </div>
  );
}

export function StatePanel({ tone = "info", title, children, action }: {
  readonly tone?: "info" | "warning" | "danger";
  readonly title: string;
  readonly children: ReactNode;
  readonly action?: ReactNode;
}) {
  return <Card className="demo-state"><Banner tone={tone}>{title}</Banner><div>{children}</div>{action}</Card>;
}
