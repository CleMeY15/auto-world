import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(new URL("../../services/search/package.json", import.meta.url));

export async function readPublication(client) {
  let disconnected = false;
  client.on("error", () => { disconnected = true; });
  let result;
  try {
    await client.connect();
    result = await client.query("SELECT aw_search.publication() AS publication");
  } finally {
    await client.end();
  }
  if (disconnected || result.rows.length !== 1) throw new Error("publication_unavailable");
  const publication = result.rows[0].publication;
  if (publication === null) return { published: false, pendingRelevant: null };

  const { indexName, revision, documentCount, pendingRelevant, snapshot } = publication;
  const { exactUtc, PROFILE } = await import("../../services/search/.prototype-dist/model.js");
  if (typeof indexName !== "string" || !/^aw-v[12]-search-[a-f0-9]{32}$/u.test(indexName)
      || !Number.isSafeInteger(revision) || revision < 1 || !Number.isSafeInteger(documentCount)
      || documentCount < 0 || documentCount > PROFILE.maxDocuments || typeof pendingRelevant !== "boolean") {
    throw new Error("publication_invalid");
  }
  exactUtc(snapshot.dataAsOf);
  return { published: true, indexName, revision, documentCount, dataAsOf: snapshot.dataAsOf, pendingRelevant };
}

async function main(args) {
  const { assertPrototypeExecution } = await import("../prototype-application/runtime.mjs");
  assertPrototypeExecution();
  const { parseArguments } = await import("../prototype-application/server.mjs");
  if (args.length !== 2 || args[0] !== "--project") throw new Error("project_required");
  const { project } = parseArguments(args);
  const { loadProject, port } = await import("../data-infra/runtime.mjs");
  const state = await loadProject(project);
  const postgresPort = await port(state, "postgres", 5432);
  const { deriveRoleCredentials } = await import("./migrations.mjs");
  const { Client } = require("pg");
  return readPublication(new Client({ host: "127.0.0.1", port: postgresPort, database: "autoworld",
    user: "aw_search_api", password: deriveRoleCredentials(state).apiPassword, ssl: false,
    options: "-c default_transaction_read_only=on", connectionTimeoutMillis: 2_000,
    statement_timeout: 5_000, query_timeout: 6_000 }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    console.log(JSON.stringify(await main(process.argv.slice(2))));
  } catch {
    console.error("prototype_search_publication_unavailable");
    process.exitCode = 1;
  }
}
