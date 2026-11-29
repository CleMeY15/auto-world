import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { adapter } from "../../connectors/_sdk/test-support/index.mjs";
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

async function verify(state) {
  const inspect = async () => {
    const { stdout, stderr } = await run("pnpm", ["--silent", "prototype:web:observation-values", "--project", state.project],
      { cwd: root, timeout: 30000 });
    assert.equal(stderr, "");
    return JSON.parse(stdout);
  };
  assert.deepEqual(await inspect(), []);

  const ingestion = createPostgresPrototype({ host: "127.0.0.1", port: await port(state, "postgres", 5432),
    password: state.credentials.pgWriter });
  try {
    const baseline = () => ingest(ingestion, createCorpusAdapter("contradictory"), "values-baseline");
    const first = await baseline();
    assert.equal(first.status, "completed");
    const readVersion = async (runId) => {
      assert.match(runId, /^run_[a-zA-Z0-9_-]+$/u);
      const row = await sql(state, `SELECT listing_id, listing_version_id FROM aw_connector.listing_versions
        WHERE source_id = '${sourceId}' AND run_id = '${runId}'`, { role: "reader" });
      const [listingId, listingVersionId] = row.trim().split("|");
      assert.match(listingVersionId, /^lv_[a-f0-9]{64}$/u);
      return { sourceId, scopeId, listingId, listingVersionId };
    };
    const price = { ...await readVersion(first.runId), field: "price", unit: "EUR", distinctValues: ["2000000", "2100000"] };
    assert.deepEqual(await inspect(), [price]);
    assert.deepEqual(await baseline(), first);
    assert.deepEqual(await inspect(), [price]);

    // One later version of the same listing. Duplicate EUR alone and mixed units cannot create groups.
    const km = (amount, confidenceBps) => ({ field: "mileage", value: { amount, unit: "km" }, confidenceBps });
    const eur = (confidenceBps) => ({ field: "price", value: { amountMinor: 1950001, currency: "EUR" }, confidenceBps });
    const next = await ingest(ingestion, adapter([{ items: [{
      sourceListingId: "publication-contradictory", outcome: "active", observations: [
        eur(9000), eur(8000), { field: "price", value: { amountMinor: 100, currency: "USD" }, confidenceBps: 9000 },
        km(10.000000000000002, 9000), km(9.999999999999998, 8000), km(10.000000000000002, 7000),
        { field: "mileage", value: { amount: 6, unit: "mi" }, confidenceBps: 9000 },
      ],
    }] }]), "values-next", "incremental");
    assert.equal(next.status, "completed");
    const mileage = { ...await readVersion(next.runId), field: "mileage", unit: "km",
      distinctValues: ["9.999999999999998", "10.000000000000002"] };
    assert.equal(mileage.listingId, price.listingId);
    assert.notEqual(mileage.listingVersionId, price.listingVersionId);
    const expected = mileage.listingVersionId < price.listingVersionId ? [mileage, price] : [price, mileage];
    assert.deepEqual(await inspect(), expected);

    // The same run ID exists under another source. It cannot supply a scope or authorize an open run.
    await sql(state, `INSERT INTO aw_connector.sources (source_id, runtime) VALUES ('src_other_fixture', '{}');
      INSERT INTO aw_connector.runs (source_id, run_id, scope_id, lease_fence, status, request_sha256, request,
        policy, checkpoint_revision, checkpoint, started_at)
      SELECT 'src_other_fixture', run_id, 'scope_' || repeat('2',64), lease_fence, status, request_sha256, request,
        policy, checkpoint_revision, checkpoint, started_at FROM aw_connector.runs WHERE run_id = '${next.runId}';
      UPDATE aw_connector.runs SET status = 'running', completed_at = NULL
        WHERE source_id = '${sourceId}' AND run_id = '${next.runId}'`, { role: "writer" });
    assert.deepEqual(await inspect(), [price]);

    await assert.rejects(run(process.execPath, [
      "--conditions=auto-world-prototype", "--conditions=auto-world-demo",
      "--import", "./scripts/prototype-web/fixtures/disconnect-reader.mjs",
      "scripts/prototype-web/inspect-observation-values.mjs", "--project", state.project,
    ], { cwd: root, timeout: 30000 }), {
      code: 1, stdout: "", stderr: "prototype_observation_values_failed\n",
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
  console.log("prototype_observation_values_verified");
}, { processExit: true });
