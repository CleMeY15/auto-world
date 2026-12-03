import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { exceptionsFor } from "../scripts/image-audit/exceptions.mjs";

function run(t, content, images = { cache: { repository: "redis", manifestDigest: "sha256:" + "a".repeat(64) } }) {
  const directory = mkdtempSync(join(tmpdir(), "compose-audit-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = join(directory, "compose.json");
  writeFileSync(file, content);
  const inventory = join(directory, "images.json");
  writeFileSync(inventory, JSON.stringify({ images }));
  return spawnSync(process.execPath, ["scripts/image-audit/images.mjs", file, inventory], { encoding: "utf8" });
}

test("emits the exact reference for each service", (t) => {
  const image = "redis@sha256:" + "a".repeat(64);
  const other = "postgres:17@sha256:" + "b".repeat(64);
  const digest = "sha256:" + "c".repeat(64);
  const result = run(t, JSON.stringify({ services: { cache: { image }, db: { image: other } } }), {
    duplicate: { repository: "redis", manifestDigest: image.split("@")[1] },
    awsCli: { repository: "amazon/aws-cli", manifestDigest: digest, platform: { digest: "different" } },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).include, [{ service: "cache", image }, { service: "db", image: other }, { service: "awsCli", image: "amazon/aws-cli@" + digest }]);
});

for (const content of ['{"services":{"db":{"image":"postgres:17"}}}', '{"services":{}}', '{']) {
  test(`rejects invalid input ${content}`, (t) => {
    const result = run(t, content);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
  });
}

test("validates expiry for every exception and scopes accepted IDs to one image", () => {
  const now = new Date("2026-12-03T10:00:00Z");
  const image = "postgres@sha256:" + "a".repeat(64);
  const line = `CVE-2025-12345 ${image} exp:2027-01-02 proof:https://example.org/report reason:Upstream scan confirms affected package`;
  assert.deepEqual(exceptionsFor(line, image, now), ["CVE-2025-12345 exp:2027-01-02"]);
  assert.deepEqual(exceptionsFor(line, "other", now), []);
  for (const invalid of ["2026-12-03", "2026-12-02", "2027-01-03", "2026-11-31"]) {
    assert.throws(() => exceptionsFor(line.replace("2027-01-02", invalid), "other", now), /expiry/);
  }
  assert.throws(() => exceptionsFor(line.split(" proof:")[0], image, now), /Invalid exception/);
  assert.throws(() => exceptionsFor(line.split(" reason:")[0], image, now), /Invalid exception/);
});
