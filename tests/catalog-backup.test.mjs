import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { join } from 'node:path';
import test from 'node:test';

const script = 'scripts/ops/catalog-backup/catalog.py';
function run(cmd, args, options) {
  return spawnSync(cmd, args, { encoding: 'utf8', ...options });
}
function ok(result) {
  assert.equal(result.status, 0, result.stderr || String(result.error));
  return result.stdout.trim();
}
function fixture(t) {
  // The verifier enforces production disk headroom. /tmp can be a small tmpfs.
  const root = mkdtempSync(join(process.cwd(), '.catalog-backup-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('capacity thresholds and COPY diagnostics', () => {
  ok(run('python3', ['-IB', 'tests/catalog-backup-unit.py']));
});

test('rotation keeps the latest dump of seven dates and four ISO weeks', (t) => {
  const root = fixture(t);
  for (let i = 0; i < 40; i++) {
    const date = new Date(Date.UTC(2025, 11, 1 + i)).toISOString().slice(0, 10).replaceAll('-', '');
    mkdirSync(join(root, date + 'T030000Z'));
    writeFileSync(join(root, date + 'T030000Z', 'receipt.json'), '{}');
  }
  const untouched = ['20251201T030000Z-manual', '20259999T030000Z', 'misc', 'unfinished.partial', '20991231T030000Z', '20251202T040000Z'];
  for (const name of untouched) mkdirSync(join(root, name));
  writeFileSync(join(root, '20991231T030000Z', 'receipt.json'), '{}');
  symlinkSync('misc', join(root, '20251110T030000Z'));
  mkdirSync(join(root, '20260109T020000Z'));
  writeFileSync(join(root, '20260109T020000Z', 'receipt.json'), '{}');
  const rotation = run('python3', ['-IB', '-c', "import runpy,sys,pathlib; runpy.run_path(sys.argv[1])['rotate'](pathlib.Path(sys.argv[2]))", script, root]);
  ok(rotation);
  assert.match(rotation.stderr, /20991231T030000Z/);
  assert.match(rotation.stderr, /20251202T040000Z/);
  const dates = ['20251221', '20251228', ...Array.from({ length: 7 }, (_, i) => '2026010' + (i + 3))];
  assert.deepEqual(readdirSync(root).sort(), [...dates.map(d => d + 'T030000Z'), ...untouched, '20251110T030000Z'].sort());
});

test('rejects a root accessible to others before invoking Docker', (t) => {
  const root = fixture(t);
  chmodSync(root, 0o750);
  const result = run('python3', [script, 'backup', '--root', root, '--container', 'fixture-unused']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /0700/);
});

test('disposable PostgreSQL 17 restores roles, archive and exact table counts', async (t) => {
  if (run('docker', ['info', '--format', '{{.ServerVersion}}']).status !== 0) return t.skip('Docker unavailable');
  const root = fixture(t);
  const role = 'fixture_owner';
  const docker = (...args) => ok(run('docker', args));
  const image = JSON.parse(readFileSync('infra/compose.json')).services.postgres.image;
  const label = 'tech.autofind.catalog-verify=' + createHash('sha256').update(root).digest('hex');
  // Simulate interruption after Docker allocated a verifier in this private root.
  const orphan = docker('create', '--network', 'none', '--label', label, image);
  t.after(() => run('docker', ['rm', '-fv', orphan]));
  const cid = ok(run('docker', ['run', '-d', '--network', 'none', '--tmpfs', '/var/lib/postgresql/data',
    '-e', 'POSTGRES_USER=' + role, '-e', 'POSTGRES_DB=autoworld', '-e', 'POSTGRES_PASSWORD', image],
  { env: { ...process.env, POSTGRES_PASSWORD: randomBytes(32).toString('hex') } }));
  t.after(() => docker('rm', '-fv', cid));
  let ready = false;
  for (let i = 0; i < 120 && !ready; i++) {
    ready = run('docker', ['exec', cid, 'pg_isready', '-qh', '127.0.0.1', '-U', role, '-d', 'autoworld']).status === 0;
    if (!ready) await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.ok(ready);
  docker('exec', cid, 'psql', '-X', '-v', 'ON_ERROR_STOP=1', '-U', role, '-d', 'autoworld', '-c',
    'CREATE ROLE reader; CREATE TABLE listings(i int); INSERT INTO listings VALUES (1),(2); GRANT SELECT ON listings TO reader');
  const cli = command => run('python3', [script, command, '--root', root, '--container', cid]);
  const foreign = docker('create', '--network', 'none', '--label', label + '-other', image);
  t.after(() => docker('rm', '-fv', foreign));
  const untouched = ['20251201T030000Z-manual.partial', 'misc.partial'];
  for (const name of [...untouched, '20251201T030000Z.partial']) mkdirSync(join(root, name));
  const otherVolume = docker('volume', 'create', '--label', label + '-other');
  t.after(() => docker('volume', 'rm', otherVolume));
  mkdirSync(join(root, '20000101T000000Z'));
  mkdirSync(join(root, '20991231T000000Z'));
  writeFileSync(join(root, '20991231T000000Z', 'receipt.json'), '{}');
  ok(cli('backup'));
  assert.ok(docker('inspect', '--format', '{{.Id}}', foreign));
  assert.deepEqual(readdirSync(root).filter(name => name.endsWith('.partial')).sort(), untouched);
  assert.equal(docker('ps', '-aq', '--filter', 'label=' + label), '');
  const dir = join(root, readdirSync(root).find(name => /^\d{8}T\d{6}Z$/.test(name) && name !== '20000101T000000Z' && name !== '20991231T000000Z'));
  const json = name => JSON.parse(readFileSync(join(dir, name)));
  const receipt = json('receipt.json');
  assert.ok(receipt.database_size_bytes > 0);
  assert.deepEqual(receipt.counts, [['public', 'listings', 2]]);
  const meta = data => ({ bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') });
  for (const name of ['globals.sql', 'autoworld.dump', 'source-counts.txt', 'receipt.json']) {
    assert.equal(statSync(join(dir, name)).mode & 0o777, 0o600);
    if (name !== 'receipt.json') assert.deepEqual(receipt.files[name], meta(readFileSync(join(dir, name))));
  }
  ok(cli('verify'));
  assert.equal(json('verify.json').ok, true);
  assert.equal(json('verify.json').oom_killed, false);
  assert.equal(docker('volume', 'inspect', '-f', '{{.Name}}', otherVolume), otherVolume);
  const oom = run('python3', ['-IB', '-c', [
    'import runpy, sys',
    'verify = runpy.run_path(sys.argv.pop(1))["main"]',
    'verify.__globals__["VERIFY_MEMORY"] = "8m"',
    'verify()',
  ].join('\n'), script, 'verify', '--root', root, '--container', cid]);
  assert.match(oom.stderr, /OOMKilled/);
  assert.equal(json('verify.json').oom_killed, true);
  assert.equal(json('verify.json').ok, false);
  const verifier = spawn('python3', [script, 'verify', '--root', root, '--container', cid]);
  const exited = once(verifier, 'exit');
  try {
    let running = '';
    for (let i = 0; i < 200 && !running && verifier.exitCode === null; i++) {
      running = docker('ps', '-q', '--filter', 'label=' + label);
      if (!running) await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.ok(running, 'verification container started');
    const limits = JSON.parse(docker('inspect', '-f', '{{json .HostConfig}}', running));
    assert.deepEqual([limits.Memory, limits.MemorySwap, limits.NanoCpus, limits.OomScoreAdj, limits.NetworkMode],
      [2 ** 30, 2 ** 30, 2e9, 1000, 'none']);
    const mounts = JSON.parse(docker('inspect', '-f', '{{json .Mounts}}', running));
    const data = mounts.find(mount => mount.Destination === '/var/lib/postgresql/data');
    assert.equal(data.Type, 'volume');
    assert.equal(docker('volume', 'inspect', '-f', '{{index .Labels "tech.autofind.catalog-verify"}}', data.Name),
      label.split('=')[1]);
    verifier.kill('SIGTERM');
    assert.deepEqual(await exited, [143, null]);
  } finally {
    if (verifier.exitCode === null && verifier.signalCode === null) {
      verifier.kill('SIGTERM');
      await exited;
    }
  }
  assert.equal(docker('ps', '-aq', '--filter', 'label=' + label), '');
  assert.equal(docker('volume', 'ls', '-q', '--filter', 'label=' + label), '');
  assert.equal(json('verify.json').ok, false);
  const sql = query => docker('exec', cid, 'psql', '-XAtq', '-U', role, '-d', 'autoworld', '-c', query);
  sql('CREATE TABLE bulk AS SELECT md5(i::text) AS value FROM generate_series(1,1000000) i');
  const backup = spawn('python3', [script, 'backup', '--root', root, '--container', cid], { detached: true });
  const backupExited = once(backup, 'exit');
  let application;
  try {
    for (let i = 0; i < 200 && backup.exitCode === null; i++) {
      application = sql("SELECT application_name FROM pg_stat_activity WHERE application_name LIKE 'autofind-catalog-backup-%' AND query LIKE 'COPY %' AND state='active'");
      if (application) break;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    assert.match(application, /^autofind-catalog-backup-[a-f0-9]{32}$/);
  } finally {
    if (backup.exitCode === null) process.kill(-backup.pid, 'SIGTERM');
    await backupExited;
  }
  assert.equal(backup.exitCode, 143);
  assert.equal(sql(`SELECT count(*) FROM pg_stat_activity WHERE application_name = '${application}'`), '0');
  assert.deepEqual(readdirSync(root).filter(name => name.endsWith('.partial')).sort(), untouched);
  const counts = Buffer.from('["public", "listings", 3]\n');
  receipt.counts[0][2] = 3;
  receipt.files['source-counts.txt'] = meta(counts);
  writeFileSync(join(dir, 'source-counts.txt'), counts);
  writeFileSync(join(dir, 'receipt.json'), JSON.stringify(receipt));
  const mismatch = cli('verify');
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /restored table counts differ/);
  assert.equal(json('verify.json').ok, false);
  assert.equal(docker('ps', '-aq', '--filter', 'label=' + label), '');
  writeFileSync(join(dir, 'autoworld.dump'), Buffer.from('PGDMP'));
  const truncated = cli('verify');
  assert.equal(truncated.status, 1);
  assert.match(truncated.stderr, /SHA-256 mismatch: autoworld.dump/);
  receipt.files['autoworld.dump'] = meta(Buffer.from('PGDMP'));
  writeFileSync(join(dir, 'receipt.json'), JSON.stringify(receipt));
  const invalidArchive = cli('verify');
  assert.equal(invalidArchive.status, 1);
  assert.match(invalidArchive.stderr, /pg_restore: error:/);
  assert.equal(json('verify.json').ok, false);
});
