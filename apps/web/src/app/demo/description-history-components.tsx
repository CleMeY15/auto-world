import type { DemoCatalogResponseV2, DemoResultV2 } from "@auto-world/demo-search-contract";
import { descriptionDifferences, descriptionHistory } from "../../demo/description-history";
import { formatObservationTimestamp } from "../../demo/observation-history";

type Declaration = ReturnType<typeof descriptionHistory>["retained"][number];

function Capture({ declaration }: { readonly declaration: Declaration }) {
  const { capturedAt } = declaration.evidence;
  return <span>Capture du <time dateTime={capturedAt}>{formatObservationTimestamp(capturedAt)}</time> · {declaration.labels ? "Source fictive du catalogue" : "Provenance non résolue"}</span>;
}

function DeclarationValue({ declaration }: { readonly declaration: Declaration }) {
  const { labels } = declaration;
  return <>
    <strong>{labels ? `${labels.makeLabel} · ${labels.modelLabel}` : "Libellés indisponibles"}</strong>
    {labels && <span>Première immatriculation fictive : {labels.firstRegistrationYear}</span>}
    <Capture declaration={declaration} />
  </>;
}

function Comparison({ chosen, current, number }: { readonly chosen: Declaration; readonly current: Declaration; readonly number: number }) {
  const differences = descriptionDifferences(chosen, current);
  if (!differences) return <span>Comparaison indisponible avec les libellés de ce catalogue.</span>;
  return (
    <details className="demo-history-disclosure">
      <summary>Comparer la déclaration {number} à la description affichée</summary>
      {chosen.evidence.capturedAt === current.evidence.capturedAt && <p>Les deux déclarations ont été capturées au même instant.</p>}
      {differences.length === 0 ? <p>Les deux déclarations indiquent la même marque, le même modèle et la même année de première immatriculation.</p> : (
        <table className="demo-declaration-diff">
          <caption>{differences.length === 1 ? "1 différence" : `${differences.length} différences`}</caption>
          <thead><tr><th scope="col">Champ</th><th scope="col">Déclaration {number}</th><th scope="col">Description affichée</th></tr></thead>
          <tbody>{differences.map(({ field, chosen, current }) => (
            <tr key={field}><th scope="row">{field}</th><td>{chosen}</td><td>{current}</td></tr>
          ))}</tbody>
        </table>
      )}
    </details>
  );
}

export function DescriptionEvidenceDetails({ result, catalog }: { readonly result: DemoResultV2; readonly catalog?: DemoCatalogResponseV2 }) {
  const { current, retained } = descriptionHistory(result, catalog);
  return (
    <section aria-labelledby="description-evidence-title" className="demo-description-history">
      <div className="demo-section-heading">
        <h2 id="description-evidence-title">Déclarations synthétiques</h2>
        <p>{result.descriptionEvidence.length > 1 ? "Plusieurs déclarations synthétiques existent pour cette publication." : result.descriptionEvidence.length === 0 ? "Aucune déclaration de description n’est disponible." : "Une déclaration synthétique est disponible pour cette publication."}</p>
      </div>
      {!current && retained.length > 0 && <p>Aucune description affichée à comparer. Les déclarations conservées restent consultables.</p>}
      {result.descriptionEvidence.length > 0 && <ol className="demo-evidence-list" role="list">
        {current && <li className="demo-history-selected">
          <h3>Description affichée</h3><DeclarationValue declaration={current} />
        </li>}
        {retained.map((declaration, index) => (
          <li key={declaration.evidence.evidenceId}>
            <h3>Déclaration {index + 1}</h3>
            <DeclarationValue declaration={declaration} />
            {current && <Comparison chosen={declaration} current={current} number={index + 1} />}
          </li>
        ))}
      </ol>}
    </section>
  );
}
