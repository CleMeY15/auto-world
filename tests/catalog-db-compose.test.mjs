import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const compose = JSON.parse(readFileSync("infra/catalog-db/compose.json", "utf8"));
const images = JSON.parse(readFileSync("infra/images.json", "utf8")).images;
const postgres = compose.services.postgres;

test("the production catalogue database uses the PostgreSQL digest of the audited inventory", () => {
  assert.equal(postgres.image, `${images.postgres.repository}@${images.postgres.manifestDigest}`);
});

test("the production catalogue database stays on loopback port 32782 with a named volume and no inline secret", () => {
  assert.equal(compose.name, "autofind-prod");
  assert.deepEqual(postgres.ports.map(({ host_ip, published, target }) => [host_ip, published, target]), [["127.0.0.1", "32782", 5432]]);
  assert.deepEqual(postgres.volumes, [{ type: "volume", source: "pgdata", target: "/var/lib/postgresql/data" }]);
  assert.deepEqual(postgres.env_file, ["postgres.env"]);
  assert.equal(postgres.environment, undefined);
  assert.equal(postgres.restart, "unless-stopped");
});

test("the production catalogue database keeps the process and logging limits of the reference postgres service", () => {
  const reference = JSON.parse(readFileSync("infra/compose.json", "utf8")).services.postgres;
  for (const key of ["pids_limit", "logging", "stop_grace_period", "command", "healthcheck"]) {
    assert.deepEqual(postgres[key], reference[key], key);
  }
});

test("the production catalogue database is sized for the two million listing Le Parking catalogue", () => {
  // 15 December 2026: 1 CPU and 768 MB made every country count time out (docs/operations/CATALOG_DATABASE.md).
  assert.equal(postgres.cpus, 4);
  assert.equal(postgres.mem_limit, "4g");
  assert.equal(postgres.memswap_limit, "4g"); // no swap, as applied live with --memory-swap 4g
});

test("the weekly image audit inventories the production Compose file", async () => {
  const { COMPOSE_FILES, inventory } = await import("../scripts/image-audit/images.mjs");
  assert.ok(COMPOSE_FILES.includes("infra/catalog-db/compose.json"));
  assert.ok(inventory().some(({ image }) => image === postgres.image));
  const workflow = readFileSync(".github/workflows/image-audit.yml", "utf8");
  assert.equal(workflow.split("- infra/catalog-db/compose.json").length - 1, 2);
});
