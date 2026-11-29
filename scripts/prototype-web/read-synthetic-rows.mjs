import { createRequire } from "node:module";
import { loadProject, port } from "../data-infra/runtime.mjs";
import { assertPrototypeExecution } from "../prototype-application/runtime.mjs";
import { parseArguments } from "../prototype-application/server.mjs";

const require = createRequire(new URL("../../services/ingestion/package.json", import.meta.url));

export async function readSyntheticRows(statement) {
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
    result = await client.query(statement, [SYNTHETIC_CORPUS_MANIFEST.source.sourceId]);
  } finally {
    await client.end();
  }
  if (connectionError) throw connectionError;
  return result.rows;
}
