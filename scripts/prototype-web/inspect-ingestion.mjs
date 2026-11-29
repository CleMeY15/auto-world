import { createRequire } from "node:module";
import { loadProject, port } from "../data-infra/runtime.mjs";
import { assertPrototypeExecution } from "../prototype-application/runtime.mjs";
import { parseArguments } from "../prototype-application/server.mjs";

const require = createRequire(new URL("../../services/ingestion/package.json", import.meta.url));

// One statement gives runs and current inventory the same MVCC snapshot.
// A completed run's fence orders its ingestion even if its finish time is unknown.
const summary = `
WITH run_summary AS (
  SELECT DISTINCT ON (source_id, scope_id) source_id, scope_id,
    CASE WHEN status = 'completed' THEN run_id END AS last_run,
    completed_at,
    (count(*) FILTER (WHERE status = 'running') OVER (PARTITION BY source_id, scope_id))::int AS open_runs
  FROM aw_connector.runs WHERE source_id = $1
  ORDER BY source_id, scope_id, (status = 'completed') DESC, lease_fence DESC, run_id
), scopes AS (
  SELECT source_id, scope_id FROM run_summary
  UNION
  SELECT source_id, scope_id FROM aw_connector.inventories WHERE source_id = $1
), volumes AS (
  SELECT source_id, scope_id,
    count(*) FILTER (WHERE state = 'active')::int AS active,
    count(*) FILTER (WHERE state = 'withdrawn')::int AS withdrawn,
    count(*) FILTER (WHERE state = 'deleted')::int AS deleted,
    count(*) FILTER (WHERE state = 'missing')::int AS missing
  FROM aw_connector.projections WHERE source_id = $1 GROUP BY source_id, scope_id
)
SELECT s.source_id AS "sourceId", scopes.scope_id AS "scopeId",
  r.last_run AS "lastCompletedRunId", r.completed_at AS "completedAt",
  coalesce(r.open_runs, 0) AS "openRuns",
  json_build_object('active', coalesce(v.active, 0), 'withdrawn', coalesce(v.withdrawn, 0),
                    'deleted', coalesce(v.deleted, 0), 'missing', coalesce(v.missing, 0)) AS projections
FROM aw_connector.sources s
LEFT JOIN scopes USING (source_id)
LEFT JOIN run_summary r ON (r.source_id, r.scope_id) = (s.source_id, scopes.scope_id)
LEFT JOIN volumes v ON (v.source_id, v.scope_id) = (s.source_id, scopes.scope_id)
WHERE s.source_id = $1
ORDER BY scopes.scope_id`;

try {
  assertPrototypeExecution();
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "--project") throw new Error("project_required");
  const { project } = parseArguments(args);
  const state = await loadProject(project);
  const { SYNTHETIC_CORPUS_MANIFEST } = await import("../../connectors/synthetic/demo/manifest.mjs");
  const { Client } = require("pg");
  const client = new Client({ host: "127.0.0.1", port: await port(state, "postgres", 5432),
    user: "aw_reader", password: state.credentials.pgReader, database: "autoworld", ssl: false,
    options: "-c default_transaction_read_only=on -c search_path=pg_catalog",
    connectionTimeoutMillis: 5000, statement_timeout: 10000 });
  let connectionError;
  client.on("error", (error) => { connectionError = error; });
  let result;
  try {
    await client.connect();
    result = await client.query(summary, [SYNTHETIC_CORPUS_MANIFEST.source.sourceId]);
  } finally {
    await client.end();
  }
  if (connectionError) throw connectionError;
  console.log(JSON.stringify(result.rows, null, 2));
} catch {
  console.error("prototype_ingestion_inspection_failed");
  process.exitCode = 1;
}
