import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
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
  const docker = (args, input) => execFileSync("docker", args, { input, encoding: "utf8", timeout: 90000 });
  const container = docker(["run","-d","--network","none","-e","POSTGRES_HOST_AUTH_METHOD=trust",
    "-e","POSTGRES_DB=autoworld","-v",socket+":/var/run/postgresql",image.repository+"@"+image.manifestDigest,
    "postgres","-c","listen_addresses="]).trim();
  t.after(() => {
    docker(["stop",container]);
    docker(["rm","-v",container]);
    rmSync(privateDir, { recursive: true, force: true });
  });
  const psql = sql => docker(["exec","-i",container,"psql","-Xq","-v","ON_ERROR_STOP=1","-U","postgres","-d","autoworld"],sql);
  for (let i=0; ; i++) {
    const logs = spawnSync("docker", ["logs", container], { encoding: "utf8" });
    if (logs.stdout.includes("PostgreSQL init process complete") &&
      spawnSync("docker", ["exec", container, "pg_isready", "-U", "postgres", "-d", "autoworld"]).status === 0) break;
    assert.ok(i < 100, logs.stderr);
    await delay(200);
  }
  psql("CREATE ROLE af_rust_export_reader LOGIN; CREATE ROLE aw_leparking_writer; CREATE ROLE aw_leparking_reader; CREATE ROLE aw_leparking_refresher;");
  const migrations = "connectors/leparking/migrations";
  for (const name of readdirSync(migrations).filter(n => n.endsWith(".up.sql")).sort()) psql(readFileSync(join(migrations,name)));
  psql(fixture);
  const connect = async user => {
    const db = new Client({ host: socket, port: 5432, database: "autoworld", user });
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
  const snapshot = async (instant=at, policy=registry) => {
    await db.query("BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ");
    // Pin only the clock expression in the fixture. The production API cannot backdate a grant.
    const clocked = { getTransactionStatus: () => db.getTransactionStatus(), query: (sql, params) => sql.includes("transaction_timestamp()") ?
      db.query(sql.replace("transaction_timestamp()", "$1::timestamptz"), [instant]) : db.query(sql, params) };
    try { return await measure(clocked, policy); } finally { await db.query("ROLLBACK"); }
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
  psql(`GRANT SELECT ON aw_leparking.catalogue, aw_leparking.page, aw_leparking.run, aw_leparking.observation,
    aw_leparking.segment, aw_leparking.country_plan, aw_leparking.brand_plan, aw_leparking.catalog_refresh_metrics TO af_rust_export_reader`);
  await t.test("projection, rétention, couverture, intentions et plan mensuel", async () => {
    const r = await snapshot();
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
    const r = await snapshot();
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
    const r = await snapshot();
    reconcile(r);
    assert.equal(r.counts.qualifiedSourceOffers,10002);
    assert.equal(r.sellerSites.unknown.offers, 9996);
    assert.ok(Object.entries(r.sellerSites).some(([key, g]) => /^site[0-9]+$/u.test(key) && g.offers === 5));
    assert.equal(r.sellerSites.small.offers, 1);
    const serviceFile = join(privateDir, "pg_service.conf");
    writeFileSync(serviceFile, `[af_rust_export_reader]\nhost=${socket}\nport=5432\ndbname=autoworld\nuser=af_rust_export_reader\n`, { mode: 0o600 });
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
});
