import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readPublication } from "./publication.mjs";

const fixture = { indexName: `aw-v2-search-${"a".repeat(32)}`, revision: 7, documentCount: 0,
  pendingRelevant: true, snapshot: { dataAsOf: "2026-11-01T12:00:00.000Z", fixtureVersion: "private-fixture" } };

function clientFor(publication) {
  return Object.assign(new EventEmitter(), { async connect() {}, async end() {},
    async query(sql) {
      assert.equal(sql, "SELECT aw_search.publication() AS publication");
      return { rows: [{ publication }] };
    } });
}

test("allowlist a V2 publication with zero documents", async () => {
  assert.deepEqual(await readPublication(clientFor(fixture)), { published: true, indexName: fixture.indexName,
    revision: 7, documentCount: 0, pendingRelevant: true, dataAsOf: fixture.snapshot.dataAsOf });
  for (const invalid of [{ revision: 0 }, { indexName: [fixture.indexName] }, { pendingRelevant: 1 },
    { documentCount: -1 }, { snapshot: { dataAsOf: "private-fixture" } }]) {
    await assert.rejects(readPublication(clientFor({ ...fixture, ...invalid })));
  }
});

test("a pg error event during teardown invalidates even a completed read", async () => {
  const client = clientFor(null);
  client.end = async () => { client.emit("error", new Error("private-connection-context")); };
  await assert.rejects(readPublication(client), { message: "publication_unavailable" });
});

test("CLI refusals have one fixed diagnostic", () => {
  const cli = fileURLToPath(new URL("./publication.mjs", import.meta.url));
  const conditions = ["--conditions=auto-world-demo", "--conditions=auto-world-prototype"];
  const project = ["--project", "aw-test-00000000-0000-4000-8000-000000000000"];
  for (const [flags, args, mode] of [[[], project, "test"], [conditions, project, "production"],
    [conditions, [], "test"], [conditions, ["--project", "aw-local-default"], "test"], [conditions, project, "test"]]) {
    const result = spawnSync(process.execPath, [...flags, cli, ...args], { encoding: "utf8",
      env: { ...process.env, NODE_OPTIONS: "", NODE_ENV: mode } });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trimEnd(), "prototype_search_publication_unavailable");
  }
});
