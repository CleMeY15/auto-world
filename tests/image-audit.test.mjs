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
  assert.deepEqual(exceptionsFor(line, "other", now, [image, "other"]), []);
  for (const invalid of ["2026-12-03", "2026-12-02", "2027-01-03", "2026-11-31"]) {
    assert.throws(() => exceptionsFor(line.replace("2027-01-02", invalid), "other", now, [image, "other"]), /expiry/);
  }
  assert.throws(() => exceptionsFor(line.split(" proof:")[0], image, now), /Invalid exception/);
  assert.throws(() => exceptionsFor(line.split(" reason:")[0], image, now), /Invalid exception/);
});

const pinned = "redis@sha256:" + "a".repeat(64);
const composeOk = JSON.stringify({ services: { cache: { image: pinned } } });
for (const [label, images] of [
  ["a missing manifest digest", { probe: { repository: "amazon/aws-cli" } }],
  ["a non-sha256 manifest digest", { probe: { repository: "amazon/aws-cli", manifestDigest: "md5:abc" } }],
  ["an empty repository", { probe: { repository: "", manifestDigest: "sha256:" + "b".repeat(64) } }],
]) {
  test(`rejects an image inventory with ${label}`, (t) => {
    const result = run(t, composeOk, images);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
  });
}

test("refuses malformed digests and references absent from the inventory", () => {
  const now = new Date("2026-12-03T10:00:00Z");
  const tail = " exp:2027-01-02 proof:https://example.org/report reason:Upstream still affected";
  assert.throws(() => exceptionsFor(`CVE-2025-12345 redis@sha256:${"a".repeat(63)}${tail}`, pinned, now, [pinned]), /Invalid exception/);
  assert.throws(() => exceptionsFor(`CVE-2025-12345 docker.io/library/${pinned}${tail}`, pinned, now, [pinned]), /Unknown image reference/);
  assert.throws(() => exceptionsFor(`CVE-2025-12345 postgres@sha256:${"c".repeat(64)}${tail}`, pinned, now, [pinned]), /Unknown image reference/);
});

test("accepts GHSA identifiers", () => {
  const now = new Date("2026-12-03T10:00:00Z");
  const line = `GHSA-2c8q-x4xh-3jfh ${pinned} exp:2027-01-02 proof:https://example.org/advisory reason:Upstream still affected`;
  assert.deepEqual(exceptionsFor(line, pinned, now, [pinned]), ["GHSA-2c8q-x4xh-3jfh exp:2027-01-02"]);
});

test("the exception command prints Trivy ignore entries for the requested image only", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "exceptions-cli-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const other = "postgres@sha256:" + "d".repeat(64);
  const compose = join(directory, "compose.json");
  const images = join(directory, "images.json");
  const ignore = join(directory, "trivyignore");
  writeFileSync(compose, JSON.stringify({ services: { cache: { image: pinned }, db: { image: other } } }));
  writeFileSync(images, JSON.stringify({ images: { cache: { repository: "redis", manifestDigest: pinned.split("@")[1] } } }));
  const expiry = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  writeFileSync(ignore, `# comment\nCVE-2026-00001 ${pinned} exp:${expiry} proof:https://example.org/a reason:Upstream still affected\nCVE-2026-00002 ${other} exp:${expiry} proof:https://example.org/b reason:Upstream still affected\n`);
  const result = spawnSync(process.execPath, ["scripts/image-audit/exceptions.mjs", pinned, ignore, compose, images], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `CVE-2026-00001 exp:${expiry}\n`);
  const unknown = spawnSync(process.execPath, ["scripts/image-audit/exceptions.mjs", pinned, ignore, compose, join(directory, "missing.json")], { encoding: "utf8" });
  assert.notEqual(unknown.status, 0);
});
