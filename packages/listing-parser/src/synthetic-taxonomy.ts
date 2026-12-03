import { parseTaxonomyRelease, type ModelId, type TaxonomyReleaseV1 } from "@auto-world/vehicle-taxonomy";

import type { ModelYearRange } from "./types.js";

/**
 * Fictitious make/model release used by the web copilot and the evaluation corpus.
 * It contains no real automotive facts: every name and production period is invented.
 * A licensed taxonomy release can replace it without changing the parser.
 */
const attributionId = "taxattr_listing_parser_synthetic";
const name = (value: string) => ({ value, attributionId });

const candidate = {
  schemaVersion: 1,
  catalogId: "taxcat_listing_parser_synthetic",
  releaseId: "taxrel_listing_parser_synthetic_1",
  revision: 1,
  releasedAt: "2026-12-02T00:00:00.000Z",
  dataMode: "synthetic",
  attributions: [{ attributionId, kind: "synthetic_fixture", fixtureRef: "packages/listing-parser/synthetic-taxonomy-v1" }],
  makes: [
    { makeId: "make_exemplar", primaryName: name("Exemplar"), aliases: [] },
    { makeId: "make_fictiva", primaryName: name("Fictiva"), aliases: [name("Fictiva Motors")] },
    { makeId: "make_imaginaut", primaryName: name("Imaginaut"), aliases: [name("Imagi")] },
    { makeId: "make_synthetica", primaryName: name("Synthetica"), aliases: [] },
  ],
  models: [
    { modelId: "model_exemplar_pivot", makeId: "make_exemplar", primaryName: name("Pivot"), aliases: [] },
    { modelId: "model_exemplar_tessel", makeId: "make_exemplar", primaryName: name("Tessel"), aliases: [] },
    { modelId: "model_fictiva_mosaique", makeId: "make_fictiva", primaryName: name("Mosaïque"), aliases: [name("Mosaique")] },
    { modelId: "model_fictiva_ondine", makeId: "make_fictiva", primaryName: name("Ondine"), aliases: [] },
    { modelId: "model_fictiva_selva", makeId: "make_fictiva", primaryName: name("Selva"), aliases: [] },
    { modelId: "model_imaginaut_mosaique", makeId: "make_imaginaut", primaryName: name("Mosaïque"), aliases: [name("Mosaique")] },
    { modelId: "model_imaginaut_orbis", makeId: "make_imaginaut", primaryName: name("Orbis"), aliases: [] },
    { modelId: "model_imaginaut_quill", makeId: "make_imaginaut", primaryName: name("Quill"), aliases: [] },
    { modelId: "model_synthetica_brume", makeId: "make_synthetica", primaryName: name("Brume"), aliases: [] },
    { modelId: "model_synthetica_lyre", makeId: "make_synthetica", primaryName: name("Lyre"), aliases: [] },
  ],
};

const parsed = parseTaxonomyRelease(candidate);
if (!parsed.success) throw new Error("synthetic_listing_taxonomy_invalid");

export const SYNTHETIC_LISTING_TAXONOMY: TaxonomyReleaseV1 = parsed.data;

/** Invented production periods for the fictitious models, used by the "outside model years" check. */
export const SYNTHETIC_MODEL_YEAR_RANGES: ReadonlyMap<ModelId, ModelYearRange> = new Map(
  ([
    ["model_exemplar_pivot", 2010, 2019],
    ["model_exemplar_tessel", 2018, 2026],
    ["model_fictiva_mosaique", 2015, 2023],
    ["model_fictiva_ondine", 2012, 2020],
    ["model_fictiva_selva", 2019, 2026],
    ["model_imaginaut_mosaique", 2008, 2016],
    ["model_imaginaut_orbis", 2014, 2022],
    ["model_imaginaut_quill", 2020, 2026],
    ["model_synthetica_brume", 2016, 2026],
    ["model_synthetica_lyre", 2005, 2013],
  ] as const).map(([modelId, from, to]) => [modelId as ModelId, Object.freeze({ from, to })]),
);
