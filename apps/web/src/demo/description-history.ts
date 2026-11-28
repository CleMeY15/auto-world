import type { DemoCatalogResponseV2, DemoDescriptionEvidenceV2, DemoResultV2 } from "@auto-world/demo-search-contract";
import { resolveDescription, type ResolvedDescriptionV2 } from "./catalog.ts";

interface Declaration {
  readonly evidence: DemoDescriptionEvidenceV2;
  readonly labels: ResolvedDescriptionV2 | undefined;
}

export function descriptionHistory(result: DemoResultV2, catalog?: DemoCatalogResponseV2) {
  const currentId = result.description.status === "authored_synthetic" ? result.description.evidenceId : undefined;
  const declarations = result.descriptionEvidence.map((evidence) => ({
    evidence,
    labels: resolveDescription(catalog, evidence.value),
  }));
  return {
    current: declarations.find(({ evidence }) => evidence.evidenceId === currentId),
    retained: declarations.filter(({ evidence }) => evidence.evidenceId !== currentId).reverse(),
  };
}

export function descriptionDifferences(chosen: Declaration, current: Declaration) {
  const chosenLabels = chosen.labels;
  const currentLabels = current.labels;
  if (!chosenLabels || !currentLabels) return undefined;
  const fields = [
    ["Marque", "makeId", "makeLabel"],
    ["Modèle", "modelId", "modelLabel"],
    ["Année de première immatriculation", "firstRegistrationYear", "firstRegistrationYear"],
  ] as const;
  return fields.flatMap(([field, key, label]) =>
    chosen.evidence.value[key] === current.evidence.value[key] ? [] : [{
      field, chosen: chosenLabels[label], current: currentLabels[label],
    }],
  );
}
