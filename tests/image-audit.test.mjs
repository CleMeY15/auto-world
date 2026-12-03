import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

function run(t, content) {
  const directory = mkdtempSync(join(tmpdir(), "compose-audit-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = join(directory, "compose.json");
  writeFileSync(file, content);
  return spawnSync(process.execPath, ["scripts/image-audit/images.mjs", file], { encoding: "utf8" });
}

test("emits the exact reference for each service", (t) => {
  const image = "redis@sha256:" + "a".repeat(64);
  const other = "postgres:17@sha256:" + "b".repeat(64);
  const result = run(t, JSON.stringify({ services: { cache: { image }, db: { image: other } } }));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).include, [{ service: "cache", image }, { service: "db", image: other }]);
});

for (const content of ['{"services":{"db":{"image":"postgres:17"}}}', '{"services":{}}', '{']) {
  test(`rejects invalid input ${content}`, (t) => {
    const result = run(t, content);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
  });
}
