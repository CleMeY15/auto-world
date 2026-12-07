import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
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
-- Both offers occur in the newer active run, only LP000002 in the complete one.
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
  const docker = (args, input) => execFileSync("docker", args, { input, env: { ...process.env, POSTGRES_PASSWORD: password }, encoding: "utf8", timeout: 90000 });
  const container = docker(["run","-d","--network","none","--memory","768m","--cpus","1",
    "-e","POSTGRES_PASSWORD","-e","POSTGRES_INITDB_ARGS=--auth-local=scram-sha-256 --auth-host=scram-sha-256",
    "-e","POSTGRES_DB=autoworld","-v",socket+":/var/run/postgresql",image.repository+"@"+image.manifestDigest,
    "postgres","-c","listen_addresses="]).trim();
  t.after(() => {
    docker(["stop",container]);
    docker(["rm","-v",container]);
    rmSync(privateDir, { recursive: true, force: true });
  });
  const psql = (sql, expiry = new Date(Date.now() + 23 * 3600000).toISOString()) => docker(["exec","-i",container,"sh","-c",
    'PGPASSWORD="$POSTGRES_PASSWORD" exec psql "$@"',"sh","-Xq","-v","ON_ERROR_STOP=1","-v","valid_until="+expiry,"-U","postgres","-d","autoworld"],sql);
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
    assert.match(runBlock("Pré-contrôle refusé"), /ROLLBACK/u);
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
    assert.equal(report.sightings.unknown,2);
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
        "SELECT url FROM aw_leparking.page", "SELECT title FROM aw_leparking.catalogue",
        "INSERT INTO aw_leparking.page DEFAULT VALUES", "UPDATE aw_leparking.run SET status=status",
        "CREATE TEMP TABLE tentative(i integer)", "REFRESH MATERIALIZED VIEW aw_leparking.catalog_current",
        "SELECT nextval('aw_leparking.fixture_sequence')", "SELECT * FROM aw_acquisition_trial.rust_exports",
      ]) await assert.rejects(raw.query(sql), { code: "42501" }, sql);
    } finally { await raw.end(); }
  });
  const dedicatedDb = await connect(dedicated);
  const fullSnapshot = () => snapshot(at, registry, dedicatedDb);
  await t.test("projection, rétention, couverture, intentions et plan mensuel", async () => {
    const r = await fullSnapshot();
    reconcile(r);
    assert.deepEqual(r.counts, {inputRecords:7, excludedRecords:5, excluded:{invalid_identity:1,ineligible_link:1,before_grant:1,future_observation:1,retention_expired:1},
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
    assert.equal(r.anomalies.total,4);
    assert.equal(r.refresh.lagSeconds,0);
    assert.deepEqual(r.freshness.firstSeen,{within1Day:1,over30Days:1});
    assert.deepEqual(r.freshness.lastSeen,{within1Day:1,within30Days:1});
    assert.equal(r.freshness.publishedOn.future,1);
    assert.deepEqual(r.sightings,{seenInLatestRun:1,retainedNotSeenInLatestRun:1,unknown:0});
    assert.deepEqual(r.sellerSites, { small: { offers: 2, fields: r.fields } });
    assert.deepEqual(r.segments, { small: { offers: 2, fields: r.fields } });
    assert.equal(r.plan.brand_plan.entries,1);
    assert.equal(r.plan.country_plan.expected,6);
    assert.deepEqual(r.plan.countryCoverage,{targeted:2,planned:1});
    assert.equal(r.plan.segments.cappedShare,1);
    assert.equal(r.plan.segments.byStatus[0].status,"capped");
    assert.deepEqual(r.intents.map(i=>i.candidateOffers),[1,1,1,1,1,0,0,0,1,0]);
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
