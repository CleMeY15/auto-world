import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { compareReports } from "../scripts/useful-inventory-compare.mjs";
import { measure, run } from "../scripts/useful-inventory-leparking.mjs";
import { fixtureInventory, measureInventory } from "../scripts/useful-inventory-baseline.mjs";

const { Client } = createRequire(new URL("../services/ingestion/package.json", import.meta.url))("pg");
const registry = JSON.parse(readFileSync("packages/source-registry/data/private-catalog/src_leparking_fr.json"));
const at = "2027-01-15T12:00:00.123456Z";
const image = JSON.parse(readFileSync("infra/images.json")).images.postgres;
const reader = "af_rust_export_reader";
const dedicated = "aw_inventory_measure";
const roleSql = readFileSync("scripts/ops/inventory-measure/role.sql", "utf8");
const revokeSql = readFileSync("scripts/ops/inventory-measure/revoke.sql", "utf8");
const restrictedText = "INDIVIDUAL_MARKER";
const fixture = `SET search_path=aw_leparking,pg_catalog;
CREATE TEMP TABLE examples(id text, seen timestamptz, eligible boolean);
INSERT INTO examples VALUES
 ('LP000001','${at}',true), ('LP000002','${at}'::timestamptz-interval '30 days',true),
 ('LP000003','${at}'::timestamptz+interval '1 microsecond',true),
 ('LP000004','${at}'::timestamptz-interval '30 days 1 microsecond',true),
 ('LP000005','2026-12-01',true), ('LP000006','${at}',false), ('bad','${at}',true);
-- Corrupt fixture deliberately exercises the diagnostic identity guard beyond the upstream CHECK.
ALTER TABLE observation DROP CONSTRAINT observation_source_listing_id_check;
INSERT INTO run VALUES ('00000000-0000-0000-0000-000000000001','2026-11-01','complete'),
 ('00000000-0000-0000-0000-000000000002','2027-01-15','active');
INSERT INTO page SELECT id,id,repeat('0',64),'x','x','GET',200,started_at,0 FROM run;
INSERT INTO observation (source_id,source_listing_id,page_id,title,url,original_url,price_eur,currency,year,mileage_km,
 brand,model,fuel,country_code,country,region,postal_code,published_on,anomalies,photos,seller_site,engine)
 SELECT 'src_leparking_fr',id,CASE WHEN id='LP000001' THEN '00000000-0000-0000-0000-000000000002'
 ELSE '00000000-0000-0000-0000-000000000001' END::uuid,'${restrictedText}','https://example.invalid',
 CASE WHEN eligible THEN 'https://www.leparking.fr/tools/'||id||'/0/T/P.html' END,
 13789,CASE WHEN id='LP000002' THEN '-' ELSE 'EUR' END,2021,0,'RENAULT','CLÍO','ÉLECTRIQUE',
 CASE WHEN id='LP000002' THEN '-' ELSE 'FR' END,'France','-',NULL,
 CASE WHEN id='LP000002' THEN '2027-02-01' ELSE '2027-01-15' END::date,2,
 ARRAY['https://img.leparking.fr/photo','https://img.leparking.fr/a/%2e%2e/b'],
 CASE WHEN id='LP000002' THEN 'other.site' ELSE '${restrictedText}.example' END,'80 kW' FROM examples;
INSERT INTO listing SELECT source_id,source_listing_id,page_id,seen-interval '1 day',seen
 FROM observation JOIN examples ON id=source_listing_id;
-- The complete run would give the opposite answer to the latest complete sweep.
INSERT INTO sweep(started_at,finished_at,status) VALUES
 ('2026-12-03','2026-12-05','complete'),('2027-01-10','2027-01-12','complete'),
 ('2027-01-13','2027-01-14','partial'),('2027-01-15',NULL,'running');
UPDATE listing SET sweep_cycle=CASE WHEN source_listing_id='LP000001' THEN 2 ELSE 1 END;
INSERT INTO observation(page_id,source_id,source_listing_id,url,title)
 VALUES ('00000000-0000-0000-0000-000000000002','src_leparking_fr','LP000002','x','x');
INSERT INTO brand_plan VALUES ('2027-01-01','A','a',6,'{"f":["France",6],"d":["Germany",2]}',2020,2026);
INSERT INTO country_plan VALUES ('2027-01-01','a','f',6,1);
INSERT INTO segment(month,brand,country,brand_id,country_id,expected,capped,status)
 VALUES ('2027-01-01','A','France','a','f',6,true,'capped'),('2026-12-01','A','France','a','f',6,false,'complete');
REFRESH MATERIALIZED VIEW catalog_current;
REFRESH MATERIALIZED VIEW catalog_choices;
GRANT USAGE ON SCHEMA aw_leparking TO af_rust_export_reader;
CREATE SCHEMA aw_acquisition_trial;
CREATE TABLE aw_acquisition_trial.rust_exports (id integer);
REVOKE ALL ON SCHEMA aw_acquisition_trial FROM PUBLIC, af_rust_export_reader;
REVOKE ALL ON aw_acquisition_trial.rust_exports FROM PUBLIC, af_rust_export_reader;
GRANT SELECT ON catalog_current, catalog_choices TO af_rust_export_reader;
`;

const ages = { within1Day:0, within7Days:0, within30Days:0, over30Days:0, future:0, missing:0 };
const relative = { under5:0, from5To10:0, from10To20:0, atLeast20:0, small:0 };
function assertPrivate(value) {
  assert.doesNotMatch(JSON.stringify(value), /LP00000|example\.invalid|https?:|13789|INDIVIDUAL_MARKER|00000000-0000/iu);
}
function reconcile(report) {
  const c = report.counts;
  assert.equal(c.inputRecords, c.excludedRecords + c.admittedSourceOffers + c.additionalRowsForOffer);
  assert.equal(c.admittedSourceOffers, c.qualifiedSourceOffers + c.conflictingOffers);
  for (const fields of [report.fields, ...Object.values(report.sellerSites).map(g => g.fields),
    ...Object.values(report.segments).map(g => g.fields)]) {
    for (const f of Object.values(fields)) {
      assert.equal(f.denominator, f.valid + f.invalid + f.missing + f.unavailable);
      assert.equal(f.populated, f.valid + f.invalid);
    }
  }
  for (const scenario of report.intents) {
    assert.equal(scenario.denominator, c.qualifiedSourceOffers);
    assert.equal(scenario.denominator, scenario.candidateOffers + Object.values(scenario.rejected).reduce((a,b) => a+b, 0));
  }
  for (const groups of [report.sellerSites, report.segments]) {
    assert.equal(Object.values(groups).reduce((n,g) => n + g.offers, 0), c.qualifiedSourceOffers);
  }
  const total = buckets => Object.values(buckets).reduce((a,b) => a+b, 0);
  if (report.sightings !== "unavailable") {
    const { sweepAgeSeconds, ...markers } = report.sightings;
    assert.ok(sweepAgeSeconds === null || sweepAgeSeconds >= 0);
    assert.equal(total(markers), c.qualifiedSourceOffers);
  }
  if (report.withdrawals !== "unavailable") assert.equal(total(report.withdrawals.byAge), report.withdrawals.total);
  if (report.priceChanges !== "unavailable") {
    const { relative, ...directions } = report.priceChanges;
    assert.equal(total(directions), c.qualifiedSourceOffers);
    assert.equal(total(relative), directions.decrease + directions.increase);
  }
  assertPrivate(report);
}

const runbook = readFileSync("docs/operations/USEFUL_INVENTORY_MEASURE.md", "utf8");
const commandBlocks = Array.from(runbook.matchAll(/^```bash\n([\s\S]*?)\n```$/gmu), match => match[1]);
function commandBlock(marker) {
  const matches = commandBlocks.filter(block => block.includes(marker));
  assert.equal(matches.length, 1, marker);
  return matches[0];
}

test("profil privé — le contrôle Bash du runbook exige 32 caractères ASCII", () => {
  const check = commandBlock("credential_installed").split("\n").find(line => line.includes("[[ $pw =~"));
  assert.ok(check);
  for (const [value, expected] of [["a".repeat(31), 1], ["Z0".repeat(16), 0], ["é".repeat(32), 1]]) {
    assert.equal(spawnSync("bash", ["-c", 'export LC_ALL=C; pw=$1\n' + check, "profil", value]).status, expected);
  }
});

test("synthetic capture retains microsecond order", () => {
  const records = fixtureInventory();
  records[0].row.observed_at = "2026-11-30T12:00:00.123457Z";
  assert.equal(measureInventory({ scope: "synthetic", asOf: "2026-11-30T12:00:00.123456Z", records }).selectedRecordAge.future, 1);
});

test("PostgreSQL 17 — stock, droits et instantané Le Parking", async t => {
  const privateDir = mkdtempSync(join(tmpdir(), "lp-measure-"));
  const socket = join(privateDir, "socket");
  mkdirSync(socket);
  chmodSync(socket, 0o777); // Container UID can create the socket inside the private parent.
  const password = randomBytes(32).toString("hex");
  const docker = (args, input, timeout = 90000) => execFileSync("docker", args, { input, env: { ...process.env, POSTGRES_PASSWORD: password }, encoding: "utf8", timeout });
  const bench = process.env.INVENTORY_BENCH === "1";
  const limits = bench ? ["--memory","4g","--memory-swap","4g","--cpus","4","--pids-limit","512"]
    : ["--memory","768m","--memory-swap","768m","--cpus","1"];
  const container = docker(["run","-d","--network","none",...limits,
    "-e","POSTGRES_PASSWORD","-e","POSTGRES_INITDB_ARGS=--auth-local=scram-sha-256 --auth-host=scram-sha-256",
    "-e","POSTGRES_DB=autoworld","-v",socket+":/var/run/postgresql",image.repository+"@"+image.manifestDigest,
    "postgres","-c","listen_addresses="]).trim();
  t.after(() => {
    docker(["stop",container]);
    docker(["rm","-v",container]);
    rmSync(privateDir, { recursive: true, force: true });
  });
  const psql = (sql, expiry = new Date(Date.now() + 23 * 3600000).toISOString(), timeout) => docker(["exec","-i",container,"sh","-c",
    'PGPASSWORD="$POSTGRES_PASSWORD" exec psql "$@"',"sh","-Xq","-v","ON_ERROR_STOP=1","-v","valid_until="+expiry,"-U","postgres","-d","autoworld"],sql,timeout);
  for (let i=0; ; i++) {
    const logs = spawnSync("docker", ["logs", container], { encoding: "utf8" });
    if (logs.stdout.includes("PostgreSQL init process complete") &&
      spawnSync("docker", ["exec", container, "pg_isready", "-U", "postgres", "-d", "autoworld"]).status === 0) break;
    assert.ok(i < 100, logs.stderr);
    await delay(200);
  }
  psql("CREATE ROLE aw_bootstrap LOGIN SUPERUSER; CREATE ROLE af_rust_export_reader LOGIN; CREATE ROLE aw_leparking_writer; CREATE ROLE aw_leparking_reader; CREATE ROLE aw_leparking_refresher;");
  const setPassword = role => psql(`\\getenv fixture_password POSTGRES_PASSWORD\nALTER ROLE ${role} PASSWORD :'fixture_password';`);
  setPassword("aw_bootstrap");
  setPassword(reader);
  const migrations = "connectors/leparking/migrations";
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".up.sql")).sort()) psql(readFileSync(join(migrations,name)));
  psql(fixture);
  const runBlock = marker => execFileSync("bash", ["-c", commandBlock(marker)], {
    env: { ...process.env, PG_CONTAINER: container }, encoding: "utf8",
  });
  await t.test("bloc 0 sur socket SCRAM sans session du lecteur", () => {
    const unauthenticated = spawnSync("docker", ["exec", container, "psql", "-Xw", "-U", "aw_bootstrap", "-d", "autoworld", "-c", "SELECT 1"], { encoding: "utf8" });
    assert.notEqual(unauthenticated.status, 0);
    assert.match(unauthenticated.stderr, /no password supplied/u);
    psql("ANALYZE aw_leparking.catalog_current");
    assert.match(runBlock("Pré-contrôle refusé"), /offres=7 observations=8 octets=\d+[\s\S]*ROLLBACK/u);
  });
  await t.test("refuse une règle non SCRAM pour le pont, même après une règle SCRAM", () => {
    const hba = ["exec", container, "sh", "-ec"];
    docker([...hba, 'cp -p "$PGDATA/pg_hba.conf" "$PGDATA/pg_hba.fixture"; echo "host autoworld aw_inventory_measure 172.16.0.0/12 reject" >> "$PGDATA/pg_hba.conf"']);
    try {
      // Sans rechargement, le fichier sur disque diffère de la configuration active : refus.
      assert.throws(() => runBlock("Pré-contrôle refusé"), /Pré-contrôle refusé/u);
      psql("SELECT pg_reload_conf()");
      assert.throws(() => runBlock("Pré-contrôle refusé"), /Méthode HBA incompatible/u);
    } finally {
      docker([...hba, 'mv "$PGDATA/pg_hba.fixture" "$PGDATA/pg_hba.conf"']);
      psql("SELECT pg_reload_conf()");
    }
  });
  await t.test("refuse proprement un mot de passe administrateur absent du conteneur", () => {
    const block = runbook.split("\n").find(line => line.startsWith("pgadmin=(docker exec -i "));
    assert.ok(block, "définition pgadmin non interactive introuvable");
    const withoutPassword = block.replace("docker exec -i ", "docker exec -i -e POSTGRES_PASSWORD= ");
    const result = spawnSync("bash", ["-c", `set -euo pipefail\n${withoutPassword}\n"\${pgadmin[@]}" <<< "SELECT 1"`], {
      env: { ...process.env, PG_CONTAINER: container }, encoding: "utf8", timeout: 20000,
    });
    assert.equal(result.error, undefined, "le bloc ne doit pas attendre une saisie");
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /mot de passe administrateur absent du conteneur/u);
    assert.doesNotMatch(result.stdout + result.stderr, /Password for user/u);
  });
  const connect = async user => {
    const db = new Client({ password, host: socket, port: 5432, database: "autoworld", user });
    await db.connect();
    // Inspect the resolved relations (including expanded views) of every stock query.
    const query = db.query.bind(db);
    db.query = async (sql, params) => {
      assert.doesNotMatch(sql, /aw_acquisition_trial/iu);
      if (/^(SELECT|WITH|DECLARE)\b/iu.test(sql.trim())) {
        const { rows } = await query("EXPLAIN (VERBOSE, FORMAT JSON) " + sql, params);
        const inspect = node => {
          if (node.Schema) assert.ok(["aw_leparking", "pg_catalog"].includes(node.Schema), node.Schema);
          for (const child of node.Plans ?? []) inspect(child);
        };
        inspect(rows[0]["QUERY PLAN"][0].Plan);
      }
      return query(sql, params);
    };
    return db;
  };
  const db = await connect(reader);
  t.after(() => db.end());
  const snapshot = async (instant=at, policy=registry, client=db) => {
    await client.query("BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ");
    // Pin only the clock expression in the fixture. The production API cannot backdate a grant.
    const clocked = { getTransactionStatus: () => client.getTransactionStatus(), query: (sql, params) => sql.includes("transaction_timestamp()") ?
      client.query(sql.replace("transaction_timestamp()", "$1::timestamptz"), [instant]) : client.query(sql, params) };
    try { return await measure(clocked, policy); } finally { await client.query("ROLLBACK"); }
  };
  await t.test("refuse transaction inscriptible, rôle inattendu, registre étranger ou expiré", async () => {
    await db.query("SET default_transaction_read_only=on; SET default_transaction_isolation='repeatable read'");
    await assert.rejects(measure(db, registry), /unsafe_transaction/u);
    await db.query("BEGIN READ WRITE ISOLATION LEVEL REPEATABLE READ");
    await assert.rejects(measure(db,registry), /unsafe_transaction/u);
    await db.query("ROLLBACK");
    const wrong = await connect("postgres");
    try { await assert.rejects(run(wrong), /unexpected_database_identity/u); } finally { await wrong.end(); }
    await assert.rejects(snapshot(at,{...registry,sourceId:"src_other_fr"}), /leparking_not_admitted/u);
    await assert.rejects(snapshot("2027-12-03T00:00:00.000000Z"), /leparking_not_admitted/u);
  });
  await t.test("droits minimaux, inconnus distincts des zéros", async () => {
    const report = await snapshot();
    reconcile(report);
    assert.equal(report.fields.currency.unavailable,2);
    assert.equal(report.sightings,"unavailable");
    assert.equal(report.withdrawals,"unavailable");
    assert.equal(report.priceChanges,"unavailable");
    assert.equal(report.refresh,"unavailable");
    assert.equal(report.plan.segments,"unavailable");
    assert.equal(report.intents[1].rejected.price_unverifiable,2);
  });
  await t.test("montant absent avec les seuls droits catalogue", async () => {
    psql("UPDATE aw_leparking.observation SET price_eur=NULL WHERE source_listing_id='LP000001'; REFRESH MATERIALIZED VIEW aw_leparking.catalog_current");
    const report = await snapshot();
    psql("UPDATE aw_leparking.observation SET price_eur=13789 WHERE source_listing_id='LP000001'; REFRESH MATERIALIZED VIEW aw_leparking.catalog_current");
    assert.equal(report.fields.priceEur.missing, 1);
    assert.equal(report.fields.price.unavailable, 2);
    assert.equal(report.intents[1].rejected.price_unverifiable, 2);
  });
  await t.test("installation atomique, droits PUBLIC et rejeu", () => {
    psql(`CREATE ROLE aw_migrator; CREATE ROLE aw_reader; CREATE ROLE aw_writer;
      ALTER DATABASE autoworld OWNER TO aw_migrator;
      REVOKE ALL ON DATABASE autoworld FROM PUBLIC;
      GRANT CONNECT ON DATABASE autoworld TO aw_migrator, aw_reader, aw_writer;
      GRANT CONNECT ON DATABASE autoworld TO af_rust_export_reader;
      REVOKE ALL ON SCHEMA public FROM PUBLIC`);
    assert.throws(() => psql(roleSql), /Droits de base inattendus/u);
    assert.match(psql("SELECT count(*) FROM pg_roles WHERE rolname='aw_inventory_measure'"), /\b0\b/u);
    runBlock("REVOKE CONNECT ON DATABASE postgres, template1");
    psql("CREATE SEQUENCE aw_leparking.fixture_sequence");
    assert.throws(() => psql(roleSql, "infinity"), /Expiration attendue/u);
    runBlock(" < scripts/ops/inventory-measure/role.sql");
    runBlock(" < scripts/ops/inventory-measure/role.sql");
    setPassword(dedicated);
    psql("GRANT SELECT ON aw_acquisition_trial.rust_exports TO aw_inventory_measure");
    assert.throws(() => psql(roleSql), /hors périmètre/u);
    psql("REVOKE SELECT ON aw_acquisition_trial.rust_exports FROM aw_inventory_measure");
    psql("GRANT SELECT (url) ON aw_leparking.page TO PUBLIC");
    assert.throws(() => psql(roleSql), /Droit de relation inattendu/u);
    psql("REVOKE SELECT (url) ON aw_leparking.page FROM PUBLIC");
    psql("GRANT UPDATE ON aw_leparking.page TO PUBLIC");
    assert.throws(() => psql(roleSql), /Droit de relation inattendu/u);
    psql("REVOKE UPDATE ON aw_leparking.page FROM PUBLIC");
  });
  await t.test("défauts de session, refus d’écriture et de lecture Leboncoin", async () => {
    const raw = new Client({ password, host: socket, database: "autoworld", user: dedicated });
    await raw.connect();
    try {
      assert.throws(() => psql(revokeSql), /session résiduelle/u);
      for (const [setting, value] of Object.entries({
        default_transaction_read_only: "on", statement_timeout: "15s",
        lock_timeout: "1s", idle_in_transaction_session_timeout: "15s",
      })) assert.equal((await raw.query("SHOW " + setting)).rows[0][setting], value);
      // Les ACL doivent aussi tenir quand le client change son défaut de session.
      await raw.query("SET default_transaction_read_only=off");
      for (const sql of [
        "SELECT title FROM aw_leparking.catalog_current", "SELECT title FROM aw_leparking.observation",
        "SELECT id FROM aw_leparking.run", "SELECT run_id FROM aw_leparking.page",
        "SELECT last_seen FROM aw_leparking.listing", "SELECT started_at FROM aw_leparking.sweep",
        "SELECT old_price_eur FROM aw_leparking.observation",
        "SELECT url FROM aw_leparking.page", "SELECT title FROM aw_leparking.catalogue",
        "INSERT INTO aw_leparking.page DEFAULT VALUES", "UPDATE aw_leparking.run SET status=status",
        "CREATE TEMP TABLE tentative(i integer)", "REFRESH MATERIALIZED VIEW aw_leparking.catalog_current",
        "SELECT nextval('aw_leparking.fixture_sequence')", "SELECT * FROM aw_acquisition_trial.rust_exports",
      ]) await assert.rejects(raw.query(sql), { code: "42501" }, sql);
    } finally { await raw.end(); }
  });
  const dedicatedDb = await connect(dedicated);
  const fullSnapshot = () => snapshot(at, registry, dedicatedDb);
  await t.test("plafonds dans l’instantané, égalité admise et dépassement refusé avant le curseur", async () => {
    // Scale down only the SQL thresholds, leaving the MVCC reads and role checks intact.
    for (const [client, offers, versions, bytes] of [
      [db, 6, 8, 4300000000], [dedicatedDb, 7, 7, 4300000000], [dedicatedDb, 7, 8, 0],
      [dedicatedDb, 7, 8, 4300000000],
    ]) {
      const limited = {
        getTransactionStatus: () => client.getTransactionStatus(),
        query(sql, params) {
          if (sql.includes("AS exceeded")) assert.equal(client.getTransactionStatus(), "T");
          return client.query(sql.replace("OFFSET 2100000", "OFFSET " + offers)
            .replace("OFFSET 6300000", "OFFSET " + versions).replace("> 4300000000", "> " + bytes), params);
        },
      };
      const result = snapshot(at, registry, limited);
      if (offers===7 && versions===8 && bytes) reconcile(await result);
      else await assert.rejects(result, /inventory_volume_exceeded/u);
      assert.equal(client.getTransactionStatus(), "I");
    }
  });
  await t.test("projection, rétention, couverture, intentions et plan mensuel", async () => {
    const r = await fullSnapshot();
    reconcile(r);
    assert.deepEqual(r.counts, {inputRecords:7, excludedRecords:5, excluded:{withdrawn:0,invalid_identity:1,ineligible_link:1,before_grant:1,future_observation:1,retention_expired:1},
      admittedSourceOffers:2,qualifiedSourceOffers:2,exactRepeatRows:0,additionalRowsForOffer:0,conflictingOffers:0,uniqueVehicles:"unmeasured"});
    assert.equal(r.registryRevision,3);
    assert.deepEqual(r.photos,{rawReferences:4,admittedReferencesOnAlignedOffers:2,admittedReferences:2,alignedOffers:2,unavailableOffers:0});
    assert.equal(r.fields.photo.valid,2);
    assert.equal(r.fields.currency.missing,1);
    assert.equal(r.fields.price.invalid,1);
    assert.equal(r.fields.saleCountry.missing,1);
    assert.equal(r.fields.rawCountry.valid,2);
    assert.equal(r.fields.region.missing,2);
    assert.equal(r.fields.enginePower.valid,2);
    assert.equal(r.fields.firstRegistrationDate.missing,2);
    assert.deepEqual(r.withdrawals,{total:0,byAge:{...ages,small:0}});
    assert.deepEqual(r.priceChanges,{decrease:0,increase:0,unchanged:1,singleObservation:0,unknown:1,relative});
    assert.equal(r.anomalies.total,4);
    assert.equal(r.refresh.lagSeconds,0);
    assert.deepEqual(r.freshness.firstSeen,{...ages,within1Day:1,over30Days:1});
    assert.deepEqual(r.freshness.lastSeen,{...ages,within1Day:1,within30Days:1});
    assert.equal(r.freshness.publishedOn.future,1);
    assert.deepEqual(r.sightings,{seenInLatestSweep:1,retainedNotSeenInLatestSweep:1,unknown:0,
      neverSeenInSweep:0,overwrittenByLaterSweep:0,sweepAgeSeconds:302400.123456});
    assert.deepEqual(r.sellerSites, { small: { offers: 2, fields: r.fields } });
    assert.deepEqual(r.segments, { small: { offers: 2, fields: r.fields } });
    assert.equal(r.plan.brand_plan.entries,1);
    assert.equal(r.plan.country_plan.expected,6);
    assert.deepEqual(r.plan.countryCoverage,{targeted:2,planned:1});
    assert.equal(r.plan.segments.cappedShare,1);
    assert.equal(r.plan.segments.byStatus.length,10);
    assert.deepEqual(r.plan.segments.byStatus.find(row => row.status==="pending"),{status:"pending",segments:0,capped:0});
    assert.equal(r.plan.segments.byStatus.find(row => row.status==="capped").segments,1);
    assert.equal(r.intents[0].rejected.over_budget,0);
    assert.deepEqual(r.intents.map(i=>i.candidateOffers),[1,1,1,1,1,0,0,0,1,0]);
  });
  await t.test("un droit auxiliaire manquant affecte seulement la mesure concernée", async () => {
    for (const [table, column, metric] of [
      ["sweep","finished_at","sightings"], ["listing","sweep_cycle","sightings"],
      ["listing","withdrawn_at","withdrawals"], ["listing","page_id","priceChanges"],
      ["observation","price_eur","priceChanges"], ["observation","currency","priceChanges"],
      ["page","observed_at","priceChanges"],
    ]) {
      psql(`REVOKE SELECT (${column}) ON aw_leparking.${table} FROM aw_inventory_measure`);
      try {
        const r = await fullSnapshot();
        reconcile(r);
        for (const key of ["sightings","withdrawals","priceChanges"]) {
          assert.equal(r[key] === "unavailable", key === metric, column);
        }
      } finally { psql(`GRANT SELECT (${column}) ON aw_leparking.${table} TO aw_inventory_measure`); }
    }
  });
  await t.test("cycle absent, non terminé ou postérieur, marqueur écrasé ou inconnu", async () => {
    psql(`SET search_path=aw_leparking,pg_catalog;
      UPDATE sweep SET status='partial' WHERE id=1;
      UPDATE sweep SET finished_at='${at}'::timestamptz+interval '1 microsecond' WHERE id=2;`);
    const missing = (await fullSnapshot()).sightings;
    assert.equal(missing.unknown,2);
    assert.equal(missing.sweepAgeSeconds,null);
    psql(`SET search_path=aw_leparking,pg_catalog;
      UPDATE sweep SET finished_at='${at}' WHERE id=2;
      UPDATE listing SET sweep_cycle=CASE WHEN source_listing_id='LP000001' THEN 4 END;`);
    assert.deepEqual((await fullSnapshot()).sightings,{seenInLatestSweep:0,retainedNotSeenInLatestSweep:0,unknown:0,
      neverSeenInSweep:1,overwrittenByLaterSweep:1,sweepAgeSeconds:0});
    psql(`UPDATE aw_leparking.listing SET sweep_cycle=CASE WHEN source_listing_id='LP000001' THEN 2 ELSE 1 END`);
  });
  await t.test("retraits avant et après rafraîchissement, âges inclusifs et cellules fusionnées", async () => {
    psql(`SET search_path=aw_leparking,pg_catalog;
      INSERT INTO observation(page_id,source_id,source_listing_id,url,title,original_url)
        SELECT '00000000-0000-0000-0000-000000000001','src_leparking_fr',id,'x','x',
        'https://www.leparking.fr/tools/'||id||'/0/T/P.html'
        FROM generate_series(1,21) n CROSS JOIN LATERAL (SELECT 'WD'||lpad(n::text,6,'0') id) ids;
      INSERT INTO listing SELECT source_id,source_listing_id,page_id,'${at}','${at}'
        FROM observation WHERE source_listing_id LIKE 'WD%';
      REFRESH MATERIALIZED VIEW catalog_current;
      UPDATE listing SET withdrawn_at='${at}'::timestamptz - CASE
        WHEN right(source_listing_id,2)::int<=5 THEN interval '1 day'
        WHEN right(source_listing_id,2)::int<=10 THEN interval '7 days'
        WHEN right(source_listing_id,2)::int<=15 THEN interval '30 days'
        WHEN right(source_listing_id,2)::int<=20 THEN interval '30 days 1 microsecond'
        ELSE interval '-1 microsecond' END WHERE source_listing_id LIKE 'WD%';`);
    const stale = await fullSnapshot();
    reconcile(stale);
    assert.equal(stale.counts.excluded.withdrawn,21);
    assert.equal(stale.counts.qualifiedSourceOffers,2);
    assert.deepEqual(stale.withdrawals,{total:21,byAge:{...ages,within1Day:5,within7Days:5,within30Days:5,over30Days:5,small:1}});
    psql("REFRESH MATERIALIZED VIEW aw_leparking.catalog_current");
    const fresh = await fullSnapshot();
    assert.deepEqual(fresh.withdrawals,stale.withdrawals);
    assert.equal(fresh.counts.inputRecords,7);
    assert.equal(fresh.counts.qualifiedSourceOffers,2);
    const diff = compareReports(stale, fresh);
    assertPrivate(diff);
    assert.equal(diff.counts.inputRecords.value,-21);
    assert.deepEqual(diff.counts.excluded.withdrawn,{value:-21,points:-75});
    assert.equal(diff.withdrawals.total.value,0);
    psql("DELETE FROM aw_leparking.listing WHERE source_listing_id LIKE 'WD%'");
  });
  await t.test("observation unique sans relecture puis relue à prix et contenu identiques", async () => {
    const seen = instant => psql(`SET search_path=aw_leparking,pg_catalog;
      UPDATE listing SET last_seen='${instant}' WHERE source_listing_id='LP000001';
      REFRESH MATERIALIZED VIEW catalog_current`);
    seen("2027-01-15T00:00:00Z");
    const once = await fullSnapshot();
    assert.deepEqual(once.priceChanges,{decrease:0,increase:0,unchanged:0,singleObservation:1,unknown:1,relative});
    seen(at);
    const reread = await fullSnapshot();
    assert.deepEqual(reread.priceChanges,{...once.priceChanges,unchanged:1,singleObservation:0});
    assert.equal(compareReports(once,reread).priceChanges.singleObservation.value,-1);
  });
  await t.test("prix par version distincte, captures simultanées, devises, lacunes et tranches", async () => {
    psql(`SET search_path=aw_leparking,pg_catalog;
      INSERT INTO page SELECT ('10000000-0000-0000-0000-'||lpad(k::text,12,'0'))::uuid,
        '00000000-0000-0000-0000-000000000001',repeat('0',64),'x','x','GET',200,
        CASE WHEN k IN (1,2) THEN '${at}'::timestamptz-interval '1 day 1 microsecond'
          WHEN k=4 THEN '${at}'::timestamptz
          ELSE '${at}'::timestamptz-interval '1 day' END,0 FROM generate_series(0,4) k;
      INSERT INTO observation(page_id,source_id,source_listing_id,url,title,original_url,price_eur,currency,old_price_eur)
        SELECT ('10000000-0000-0000-0000-'||lpad(k::text,12,'0'))::uuid,'src_leparking_fr',id,'x','x',
          'https://www.leparking.fr/tools/'||id||'/0/T/P.html',
          CASE WHEN k=2 AND i=22 OR k=3 AND i=23 THEN NULL WHEN k IN (1,4) THEN 5000
            WHEN k<>3 THEN 10000 WHEN i<=5 THEN 9500 WHEN i<=10 THEN 11000
            WHEN i<=15 THEN 8000 WHEN i<=19 THEN 9999 ELSE 10000 END,
          CASE WHEN (i=24 AND k=2) OR (i=25 AND k=3) THEN 'USD' ELSE 'EUR' END,30000
        FROM generate_series(1,26) i CROSS JOIN generate_series(1,4) k
        CROSS JOIN LATERAL (SELECT 'PC'||lpad(i::text,6,'0') id) ids
        WHERE k>0 AND (i<>26 OR k=3);
      -- A smaller UUID at the current instant cannot supply a previous price.
      INSERT INTO observation(page_id,source_id,source_listing_id,url,title,price_eur,currency)
        VALUES ('10000000-0000-0000-0000-000000000000','src_leparking_fr','PC000026','x','x',5000,'EUR');
      INSERT INTO listing SELECT source_id,source_listing_id,page_id,'2026-12-01','${at}'
        FROM observation WHERE source_listing_id LIKE 'PC%' AND page_id='10000000-0000-0000-0000-000000000003';
      REFRESH MATERIALIZED VIEW catalog_current;`);
    const r = await fullSnapshot();
    reconcile(r);
    assert.equal(r.counts.qualifiedSourceOffers,28);
    // LP exclusions sort between the two initial offers and the PC group.
    // Numbering only eligible rows in any one cursor shifts the association.
    assert.equal(r.photos.alignedOffers,28);
    assert.equal(r.anomalies.missingOffers,26);
    assert.equal(r.fields.currency.valid,27);
    assert.deepEqual(r.priceChanges,{decrease:14,increase:5,unchanged:4,singleObservation:0,unknown:5,
      relative:{...relative,from5To10:5,from10To20:5,atLeast20:5,small:4}});
    psql(`SET search_path=aw_leparking,pg_catalog;
      UPDATE listing SET last_seen=last_seen+interval '1 second' WHERE source_listing_id='PC000001';`);
    assert.equal((await fullSnapshot()).priceChanges.unknown,6);
    psql(`DELETE FROM aw_leparking.listing WHERE source_listing_id LIKE 'PC%';
      REFRESH MATERIALIZED VIEW aw_leparking.catalog_current`);
  });
  await t.test("retard de matérialisation et enrichissement devenu incomparable", async () => {
    psql("UPDATE aw_leparking.listing SET last_seen=last_seen+interval '10 seconds' WHERE source_listing_id='LP000001'");
    const r = await fullSnapshot();
    assert.ok(r.refresh.lagSeconds>9);
    assert.equal(r.photos.unavailableOffers,1);
    assert.equal(r.fields.currency.unavailable,1);
  });
  await t.test("plus de 10 000 offres et CLI sans export", async () => {
    psql(`SET search_path=aw_leparking,pg_catalog;
      INSERT INTO observation(page_id,source_id,source_listing_id,url,title,original_url,seller_site)
      SELECT '00000000-0000-0000-0000-000000000001','src_leparking_fr',lpad(n::text,8,'0'),'x','${restrictedText}',
      'https://www.leparking.fr/tools/'||lpad(n::text,8,'0')||'/0/T/P.html', CASE WHEN n <= 5 THEN 'threshold.site' END FROM generate_series(1,10001)n;
      INSERT INTO listing SELECT source_id,source_listing_id,page_id,'${at}','${at}' FROM observation WHERE source_listing_id ~ '^[0-9]{8}$';
      REFRESH MATERIALIZED VIEW catalog_current; ANALYZE;`);
    const r = await fullSnapshot();
    reconcile(r);
    assert.equal(r.counts.qualifiedSourceOffers,10002);
    assert.equal(r.sellerSites.unknown.offers, 9996);
    assert.ok(Object.entries(r.sellerSites).some(([key, g]) => /^site[0-9]+$/u.test(key) && g.offers === 5));
    assert.equal(r.sellerSites.small.offers, 1);
    await dedicatedDb.end();
    const serviceFile = join(privateDir, "pg_service.conf");
    writeFileSync(serviceFile, `[${dedicated}]\nhost=${socket}\nport=5432\ndbname=autoworld\nuser=${dedicated}\npassword=${password}\nsslmode=disable\n`, { mode: 0o600 });
    const cli = spawnSync("/bin/sh", ["-c",
      'PGSERVICEFILE="$CREDENTIALS_DIRECTORY/pg_service.conf" exec "$1" scripts/useful-inventory-leparking.mjs',
      "measure", process.execPath], {
      env: { ...process.env, CREDENTIALS_DIRECTORY: privateDir, PGHOST: join(privateDir, "absent"), PGPORT: "1" },
      encoding: "utf8",
    });
    assertPrivate(cli.stdout+cli.stderr);
    // CLI uses the actual transaction clock. The registry has a finite grant.
    const now = new Date().toISOString();
    if (now >= registry.revisions.at(-1).event.at && now < registry.revisions.at(-1).configuration.policy.authorization.validUntil) {
      assert.equal(cli.status,0,cli.stderr);
      reconcile(JSON.parse(cli.stdout));
    } else {
      assert.equal(cli.status,1);
      assert.equal(cli.stdout,"");
      assert.match(cli.stderr,/leparking_not_admitted/u);
    }
    writeFileSync(serviceFile, `[af_rust_export_reader]\nhost=${socket}\ndbname=autoworld\nuser=${restrictedText}\n`);
    const refused = spawnSync(process.execPath, ["scripts/useful-inventory-leparking.mjs"], {
      env: { ...process.env, PGSERVICEFILE: serviceFile }, encoding: "utf8",
    });
    assert.equal(refused.status, 1);
    assert.equal(refused.stdout, "");
    assert.equal(refused.stderr.trim(), "unexpected_database_identity");
  });
  if (bench) {
    await t.test("trois mesures à 2,1 M d’offres dispersées et 6,3 M d’observations, dont une sous charge", async t => {
      const limits = docker(["exec",container,"cat","/sys/fs/cgroup/cpu.max","/sys/fs/cgroup/memory.max","/sys/fs/cgroup/memory.swap.max"]);
      assert.deepEqual(limits.trim().split("\n"),["400000 100000","4294967296","0"]);
      const admin = new Client({ password, host:socket, port:5432, database:"autoworld", user:"postgres" });
      await admin.connect();
      try {
        await prepareScale(admin);
        assert.equal((await admin.query("SHOW shared_buffers")).rows[0].shared_buffers,"128MB");
        const durations = [];
        for (let pass=1; pass<=3; pass++) {
          durations.push(await measureScale(t, socket, password, pass, admin));
        }
        const [, medianMs, maximumMs] = durations.sort((a,b) => a-b);
        t.diagnostic(JSON.stringify({ medianMs, maximumMs }));
        assert.ok(maximumMs <= 210000, "marge de 30 % sur la transaction");
        // The simulated collector has committed new versions since snapshot 3.
        const after = await connect(dedicated);
        try { await assert.rejects(snapshot(at,registry,after), /inventory_volume_exceeded/u); }
        finally { await after.end(); }
        assert.throws(() => runBlock("Pré-contrôle refusé"), /volume hors qualification/u);
      } finally {
        // Restore a small projection for the independent reader check after revocation.
        try { await admin.query("TRUNCATE listing, observation; REFRESH MATERIALIZED VIEW catalog_current; REFRESH MATERIALIZED VIEW catalog_choices"); }
        finally { await admin.end(); }
      }
    });
  }
  await t.test("retrait atomique et connexion refusée", async () => {
    psql("ALTER SEQUENCE aw_leparking.fixture_sequence OWNER TO aw_inventory_measure");
    assert.throws(() => psql(revokeSql), /Dépendance ou session résiduelle/u);
    psql("ALTER SEQUENCE aw_leparking.fixture_sequence OWNER TO postgres");
    assert.match(runBlock("role_and_sessions_removed"), /role_and_sessions_removed/u);
    assert.match(runBlock("role_and_sessions_removed"), /déjà retiré/u);
    const removed = new Client({ password, host: socket, database: "autoworld", user: dedicated });
    await assert.rejects(removed.connect(), { code: "28P01" });
    reconcile(await snapshot());
  });
});

async function prepareScale(admin) {
  const started = performance.now();
  const progress = label => console.log(`${label} +${Math.round((performance.now()-started)/1000)} s`);
  await admin.query("SET search_path=aw_leparking,pg_catalog; TRUNCATE listing, observation");
  // 20 offers per page, 6 capture passes, then 42,000 pages of identical rereads.
  // Three fifths of offers have one version, two fifths have six (mean 3).
  // Each stride is coprime to both population sizes. Change order between passes.
  // 995369 inverts the first stride modulo 2100000 to recover first_seen.
  const strides = [104729, 130363, 154859, 179429, 203807, 228017];
  for (let pass=0; pass<strides.length; pass++) {
    const n = pass ? 840000 : 2100000;
    const instant = `'${at}'::timestamptz - interval '7 days' + ${pass} * interval '1 day'`;
    const page = `md5('bench-${pass}-'||(pos/20))::uuid`;
    await admin.query(`INSERT INTO page SELECT ${page},'00000000-0000-0000-0000-000000000001',
      repeat('0',64),'x','x','GET',200,${instant}+(pos/20)*interval '0.5 second',0
      FROM generate_series(0,${n-1},20) pos`);
    for (let lo=0; lo<n; lo+=100000) {
      const batch = `WITH shuffled AS (
          SELECT pos, ((pos::bigint*${strides[pass]}+7919*${pass})%${n})::int AS slot
          FROM generate_series(${lo},${Math.min(n,lo+100000)-1}) pos
        ), offers AS (
          SELECT pos, ${pass ? "slot/2*5+slot%2" : "slot"} AS i FROM shuffled
        )`;
      await admin.query(`${batch}
        INSERT INTO observation(page_id,source_id,source_listing_id,url,title,price_eur,currency,year,
          mileage_km,brand,model,fuel,country_code,country,region,postal_code,published_on,anomalies,
          photos,seller_site,engine,original_url,detail_url)
        SELECT ${page},'src_leparking_fr',id,'https://example.invalid',
          repeat('x',100),20000+(i%2*2-1)*${pass}*1000,'EUR',2000+i%25,i%300000,'Marque '||(i%40),
          'Modèle '||(i%301),'Diesel','FR','France','Centre','45000','2027-01-01',0,
          ARRAY[rpad('https://img.leparking.fr/'||id||'/',90,'0')],'exemple.site','80 kW',
          'https://www.leparking.fr/tools/'||id||'/0/L/P.html','https://example.invalid/'||id
        FROM offers CROSS JOIN LATERAL (SELECT lpad(i::text,8,'0') id) ids ORDER BY pos`);
      if (pass===0 || pass===5) {
        await admin.query(`${batch}
          INSERT INTO listing(source_id,source_listing_id,page_id,first_seen,last_seen,last_capture_id,sweep_cycle)
          SELECT 'src_leparking_fr',lpad(i::text,8,'0'),${page},
            '${at}'::timestamptz-interval '7 days' + (i::bigint*995369 % 2100000 / 20)*interval '0.5 second',
            CASE WHEN i%5>=3 THEN '${at}'::timestamptz-interval '12 hours'+(i/50)*interval '0.5 second'
              ELSE ${instant}+(pos/20)*interval '0.5 second' END,
            CASE WHEN i%5>=3 THEN md5('reread-'||(i/50))::uuid ELSE ${page} END,2
          FROM offers WHERE ${pass}=5 OR i%5>=2 ORDER BY pos`);
      }
    }
    progress(`Passe ${pass+1} (${n} observations)`);
  }
  await admin.query(`INSERT INTO page SELECT md5('reread-'||i)::uuid,'00000000-0000-0000-0000-000000000001',
    repeat('0',64),'x','x','GET',200,'${at}'::timestamptz-interval '12 hours'+i*interval '0.5 second',0
    FROM generate_series(0,41999) i`);
  await admin.query("VACUUM (ANALYZE) observation");
  await admin.query("ANALYZE listing; ANALYZE page");
  progress("Tables analysées");
  await admin.query("REFRESH MATERIALIZED VIEW catalog_current");
  progress("Projection rafraîchie");
  await admin.query("REFRESH MATERIALIZED VIEW catalog_choices");
  await admin.query("ANALYZE catalog_current; ANALYZE catalog_choices");
  const { rows:[size] } = await admin.query(`SELECT version(), count(*)::int AS observations,
    pg_total_relation_size('observation')::float8 AS bytes,
    (SELECT correlation FROM pg_stats WHERE schemaname='aw_leparking'
      AND tablename='observation' AND attname='source_listing_id') AS correlation
    FROM observation`);
  progress(JSON.stringify(size));
  assert.equal(size.observations,6300000);
  assert.ok(size.bytes<=4300000000 && size.bytes>4000000000);
  assert.ok(Number.isFinite(size.correlation) && Math.abs(size.correlation)<0.05);
}

// Two committed pages per second (20 changed offers each), alongside a real
// concurrent rebuild of the projection. Both start after the reader snapshot.
async function collect(writer, signal) {
  let pages = 0;
  while (!signal.aborted) {
    const { rowCount } = await writer.query(`WITH capture AS (
      INSERT INTO aw_leparking.page SELECT md5('load-'||$1::text)::uuid,
        '00000000-0000-0000-0000-000000000001',repeat('0',64),'x','x','GET',200,
        '${at}'::timestamptz + ($1::int+1)*interval '0.5 second',0 RETURNING id,observed_at
    ), versions AS (
      INSERT INTO aw_leparking.observation(page_id,source_id,source_listing_id,url,title,price_eur,currency,original_url)
        SELECT capture.id,'src_leparking_fr',offer,'x','x',19000,'EUR',
          'https://www.leparking.fr/tools/'||offer||'/0/L/P.html'
        FROM capture CROSS JOIN generate_series(0,19) i
        CROSS JOIN LATERAL (SELECT lpad(($1::int*20+i)::text,8,'0') offer) ids
        RETURNING source_id,source_listing_id,page_id
    ) UPDATE aw_leparking.listing l SET page_id=v.page_id,last_capture_id=v.page_id,
        last_seen=c.observed_at,sweep_cycle=4
      FROM versions v JOIN capture c ON c.id=v.page_id
      WHERE l.source_id=v.source_id AND l.source_listing_id=v.source_listing_id`, [pages]);
    assert.equal(rowCount, 20);
    pages++;
    await delay(500);
  }
  return pages;
}

async function measureScale(t, socket, password, pass, admin) {
  const client = new Client({ password, host: socket, port: 5432, database: "autoworld", user: dedicated });
  await client.connect();
  client.on("error", error => t.diagnostic(String(error.code ?? error.message)));
  const writer = pass===3 ? new Client({ password, host:socket, port:5432, database:"autoworld", user:"postgres" }) : null;
  const controller = new globalThis.AbortController();
  let longest = 0, fetched = 0, operation, load, loadStarted;
  await writer?.connect();
  const start = performance.now();
  const timed = async (sql, params) => {
    const before = performance.now();
    const result = await client.query(sql, params);
    const duration = performance.now()-before;
    const label = sql.startsWith("FETCH") ? sql : sql.split(" ")[0];
    if (duration>longest) { longest = duration; operation = label; }
    if (duration>1000) console.log(`${label} · ${fetched} offres · appel ${Math.round(duration)} ms`);
    return result;
  };
  try {
    const report = await run({
      getTransactionStatus: () => client.getTransactionStatus(),
      async query(sql, params) {
        if (sql.includes("transaction_timestamp()")) {
          const { rows } = await timed(`SELECT current_setting('statement_timeout') statement,
            current_setting('transaction_timeout') tx, current_setting('transaction_read_only') ro`);
          assert.deepEqual(rows[0], { statement: "15s", tx: "5min", ro: "on" });
          sql = sql.replace("transaction_timestamp()", "$1::timestamptz");
          params = [at];
        }
        if (sql.startsWith("DECLARE") && pass===1) {
          const plan = await timed("EXPLAIN (COSTS OFF) " + sql, params);
          console.log(plan.rows.map(r => r["QUERY PLAN"]).join("\n"));
        }
        const result = await timed(sql, params);
        if (writer && sql.includes("current_database()")) {
          loadStarted = performance.now();
          load = Promise.allSettled([
            collect(writer, controller.signal),
            admin.query("REFRESH MATERIALIZED VIEW CONCURRENTLY catalog_current")
              .then(() => Math.round(performance.now()-loadStarted)),
          ]);
        }
        if (sql.endsWith("FROM offers")) {
          fetched += result.rowCount;
          if (fetched && fetched % 256000 === 0) console.log(`${fetched} offres en ${Math.round(performance.now()-start)} ms`);
        }
        return result;
      },
    });
    const elapsed = Math.ceil(performance.now()-start);
    controller.abort();
    t.diagnostic(JSON.stringify({ pass, elapsed, durationMs: report.durationMs, maxRssKiB: process.resourceUsage().maxRSS, longestMs: Math.round(longest), operation }));
    if (writer) {
      const [writes, refresh] = await load;
      for (const result of [writes, refresh]) if (result.status==="rejected") throw result.reason;
      const overlap = Math.min(refresh.value, elapsed-(loadStarted-start));
      assert.ok(overlap>=elapsed/2, "rafraîchissement concurrent sur au moins la moitié de la mesure");
      assert.ok(writes.value>=elapsed/1000, "au moins une page validée par seconde en moyenne");
      t.diagnostic(JSON.stringify({ loadStartMs:Math.round(loadStarted-start), pages:writes.value,
        observations:writes.value*20, refreshMs:refresh.value }));
    }
    assert.equal(client.getTransactionStatus(), "I");
    assert.ok(elapsed < 300000);
    assert.ok(longest < 15000);
    reconcile(report);
    assert.equal(report.counts.inputRecords, 2100000);
    assert.equal(report.counts.qualifiedSourceOffers, 2100000);
    assert.equal(report.sightings.seenInLatestSweep, 2100000);
    assert.equal(report.photos.alignedOffers, 2100000);
    assert.equal(report.photos.rawReferences, 2100000);
    assert.equal(report.anomalies.measuredOffers, 2100000);
    assert.deepEqual(report.priceChanges, { decrease:420000, increase:420000, unchanged:840000,
      singleObservation:420000, unknown:0, relative:{...relative,under5:420000,from5To10:420000} });
    return elapsed;
  } finally {
    controller.abort();
    await load;
    await writer?.end();
    await client.end();
  }
}
