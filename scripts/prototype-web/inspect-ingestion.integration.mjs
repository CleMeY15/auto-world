import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createCorpusAdapter } from "../../connectors/synthetic/demo/adapter.mjs";
import { SYNTHETIC_CORPUS_MANIFEST } from "../../connectors/synthetic/demo/manifest.mjs";
import { createPostgresPrototype } from "../../services/ingestion/.prototype-dist/index.js";
import { protectedRecovery, withCancellation } from "../data-infra/cancellation.mjs";
import { discardTestProject } from "../data-infra/ephemeral.mjs";
import { compose, initProject, port, reset, root, sql, withProjectLock } from "../data-infra/runtime.mjs";
import { assertPrototypeExecution } from "../prototype-application/runtime.mjs";
import { migrate } from "../prototype-postgres/migrations.mjs";
import { ingest } from "../prototype-shared/ingestion.mjs";

const run = promisify(execFile);
const { sourceId, scopeId } = SYNTHETIC_CORPUS_MANIFEST.source;
const otherScope = `scope_${"2".repeat(64)}`;
const zeros = { active: 0, withdrawn: 0, deleted: 0, missing: 0 };

async function verify(state) {
  const inspect = async () => {
    const { stdout, stderr } = await run("pnpm", ["--silent", "prototype:web:ingestion", "--project", state.project],
      { cwd: root, timeout: 30000 });
    assert.equal(stderr, "");
    return JSON.parse(stdout);
  };
  const writeFixture = (statement) => sql(state, statement, { role: "writer" });
  assert.deepEqual(await inspect(), []);
  const ingestion = createPostgresPrototype({ host: "127.0.0.1", port: await port(state, "postgres", 5432),
    password: state.credentials.pgWriter });
  try {
    const signal = globalThis.AbortSignal.timeout(5000);
    const lease = await ingestion.lease.acquire({ sourceId, runId: "run_fixture", ttlMs: 5000, signal });
    await ingestion.lease.release({ lease, signal });
    // Registry-only row. A second fabricated sentinel outside the manifest must never appear.
    await writeFixture(`INSERT INTO aw_connector.sources (source_id, runtime)
      VALUES ('src_outside_fixture', '{}')`);
    const empty = { sourceId, scopeId: null, lastCompletedRunId: null, completedAt: null, openRuns: 0, projections: zeros };
    assert.deepEqual(await inspect(), [empty]);

    // The public SDK fixture has just one scope. Author the second partition directly
    // against the migration to exercise inventory-only and open-only states.
    await writeFixture(`INSERT INTO aw_connector.inventories VALUES ('${sourceId}', '${otherScope}', 'empty', 0, '{}')`);
    assert.deepEqual(await inspect(), [{ ...empty, scopeId: otherScope }]);
    await writeFixture(`INSERT INTO aw_connector.runs
      (source_id, run_id, scope_id, lease_fence, status, request_sha256, request, policy,
       checkpoint_revision, checkpoint, started_at)
      VALUES ('${sourceId}', 'run_open', '${otherScope}', 0, 'running', repeat('0',64), '{}', '{}', 0, '{}', now()),
             ('${sourceId}', 'run_open2', '${otherScope}', 1, 'running', repeat('0',64), '{}', '{}', 0, '{}', now());
      INSERT INTO aw_connector.projections (source_id, scope_id, listing_id, source_listing_id, state, revision, projection)
      VALUES ('${sourceId}', '${otherScope}', 'lst_a', 'fixture-a', 'deleted', 1, '{}'),
             ('${sourceId}', '${otherScope}', 'lst_b', 'fixture-b', 'missing', 1, '{}')`);
    const other = { ...empty, scopeId: otherScope, openRuns: 2, projections: { ...zeros, deleted: 1, missing: 1 } };
    assert.deepEqual(await inspect(), [other]);

    const baseline = await ingest(ingestion, createCorpusAdapter("withdrawnBaseline"), "inspection-baseline");
    assert.equal(baseline.status, "completed");
    const baselineRows = await inspect();
    assert.deepEqual(baselineRows.find((row) => row.scopeId === scopeId).projections, { ...zeros, active: 1 });
    const withdraw = () => ingest(ingestion, createCorpusAdapter("withdrawnDelta"), "inspection-withdraw", "incremental");
    const delta = await withdraw();
    assert.equal(delta.status, "completed");
    const completedAt = (await sql(state, `SELECT to_char(completed_at AT TIME ZONE 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') FROM aw_connector.runs WHERE scope_id='${scopeId}' AND status='completed' ORDER BY lease_fence DESC LIMIT 1`, { role: "reader" })).trim();
    assert.match(completedAt, /^\d{4}-.*Z$/u);
    const snapshot = await inspect();
    assert.deepEqual(snapshot, [other, { sourceId, scopeId, lastCompletedRunId: delta.runId, completedAt,
      openRuns: 0, projections: { ...zeros, withdrawn: 1 } }]);
    assert.deepEqual(await withdraw(), delta);
    assert.deepEqual(await inspect(), snapshot);
    await writeFixture(`UPDATE aw_connector.runs SET status='completed' WHERE run_id='run_open'`);
    assert.deepEqual((await inspect())[0], { ...other, openRuns: 1, lastCompletedRunId: "run_open" });

    // Drop the authenticated socket immediately after the diagnostic submits its real query.
    await assert.rejects(run(process.execPath, [
      "--conditions=auto-world-prototype", "--conditions=auto-world-demo",
      "--import", "./scripts/prototype-web/fixtures/disconnect-reader.mjs",
      "scripts/prototype-web/inspect-ingestion.mjs", "--project", state.project,
    ], { cwd: root, timeout: 30000 }), {
      code: 1, stdout: "", stderr: "prototype_ingestion_inspection_failed\n",
    });
  } finally {
    await ingestion.close();
  }
}

await withCancellation(async () => {
  assertPrototypeExecution();
  const state = await initProject({ test: true });
  try {
    await compose(state, ["up", "--detach", "--wait", "--wait-timeout", "120", "postgres"], { timeoutMs: 150000 });
    await migrate(state);
    await verify(state);
  } finally {
    await protectedRecovery(() => withProjectLock(state, async () => {
      await reset(state);
      await discardTestProject(state);
    }));
  }
  console.log("prototype_ingestion_inspection_verified");
}, { processExit: true });
