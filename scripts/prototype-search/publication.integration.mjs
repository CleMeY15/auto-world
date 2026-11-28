import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { createPostgresPrototype } from "../../services/ingestion/.prototype-dist/index.js";
import { createSearchPrototype } from "../../services/search/.prototype-dist/index.js";
import { initProject, withProjectLock, compose, port, reset } from "../data-infra/runtime.mjs";
import { discardTestProject } from "../data-infra/ephemeral.mjs";
import { protectedRecovery, withCancellation } from "../data-infra/cancellation.mjs";
import { assertPrototypeExecution } from "../prototype-application/runtime.mjs";
import { migrate as migrateConnector } from "../prototype-postgres/migrations.mjs";
import { generatedAdapter, ingest } from "../prototype-shared/ingestion.mjs";
import { migrate, provisionRoles } from "./migrations.mjs";

test("observe two publications and an unconsumed delta on the owned prototype", async () => {
  assertPrototypeExecution();
  await withCancellation(async () => {
    const state = await initProject({ test: true });
    const read = () => JSON.parse(execFileSync(process.execPath, ["--conditions=auto-world-demo", "--conditions=auto-world-prototype",
      fileURLToPath(new URL("./publication.mjs", import.meta.url)), "--project", state.project], { encoding: "utf8", timeout: 60_000 }));
    try {
      await withProjectLock(state, async () => {
        await compose(state, ["up", "--detach", "--wait", "--wait-timeout", "180", "postgres", "opensearch"], { timeoutMs: 300_000 });
        await migrateConnector(state);
        const credentials = await provisionRoles(state);
        await migrate(state, "up", 2);
        const postgresPort = await port(state, "postgres", 5432);
        const searchPort = await port(state, "opensearch", 9200);
        const postgres = { host: "127.0.0.1", port: postgresPort };
        const ingestion = createPostgresPrototype({ ...postgres, password: state.credentials.pgWriter });
        const search = createSearchPrototype({ postgres: { ...postgres, ...credentials }, opensearch: { port: searchPort } });
        try {
          assert.deepEqual(read(), { published: false, pendingRelevant: null });
          assert.equal((await ingest(ingestion, generatedAdapter(2), "diagnostic-full")).status, "completed");
          assert.deepEqual(read(), { published: false, pendingRelevant: null });
          assert.equal((await search.consume()).status, "published");
          const first = read();
          assert.match(first.indexName, /^aw-v1-search-[a-f0-9]{32}$/u);
          assert.equal(new Date(first.dataAsOf).toISOString(), first.dataAsOf);
          assert.deepEqual(first, { published: true, indexName: first.indexName, revision: 1,
            documentCount: 2, dataAsOf: first.dataAsOf, pendingRelevant: false });

          assert.equal((await ingest(ingestion, generatedAdapter(1, 2), "diagnostic-delta", "incremental")).status, "completed");
          for (let index = 0; index < 2; index++) assert.deepEqual(read(), { ...first, pendingRelevant: true });
          assert.equal((await search.consume()).status, "published");
          const second = read();
          assert.match(second.indexName, /^aw-v1-search-[a-f0-9]{32}$/u);
          assert.notEqual(second.indexName, first.indexName);
          assert.ok(Date.parse(second.dataAsOf) > Date.parse(first.dataAsOf));
          assert.deepEqual(second, { published: true, indexName: second.indexName, revision: 2,
            documentCount: 3, dataAsOf: second.dataAsOf, pendingRelevant: false });
        } finally {
          await Promise.all([ingestion.close(), search.close()]);
        }
      });
    } finally {
      await protectedRecovery(() => withProjectLock(state, async () => {
        await reset(state);
        await discardTestProject(state);
      }));
    }
  });
});
