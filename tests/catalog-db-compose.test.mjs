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
