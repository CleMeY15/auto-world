import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { buyerIntents, buyerRejection } from "./useful-inventory-baseline.mjs";

const { Client } = createRequire(new URL("../services/ingestion/package.json", import.meta.url))("pg");
const source = "src_leparking_fr";
const reader = "af_rust_export_reader";
const dedicatedReader = "aw_inventory_measure";
const readers = [reader, dedicatedReader];
const registryFile = new URL("../packages/source-registry/data/private-catalog/src_leparking_fr.json", import.meta.url);
const unavailable = "unavailable";
const sum = values => values.reduce((a, b) => a + b, 0);
const fold = value => value?.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const intents = buyerIntents.map(intent => ({ ...intent, brand: fold(intent.brand), model: fold(intent.model), fuel: fold(intent.fuel) }));
const textValue = value => value?.trim() && value.trim() !== "-" ? value.trim() : null;
const supportedCurrency = value => ["EUR", "USD", "KRW"].includes(value);
const iso2 = value => /^[A-Z]{2}$/u.test(value);
const state = (value, valid = true) => value == null ? "missing" : valid ? "valid" : "invalid";

const auxiliaryColumns = {
  catalogue: "source_id source_listing_id last_seen price_eur currency photos anomalies",
  catalog_refresh_metrics: "collected displayed current_rows choices_rows",
  run: "id started_at status",
  page: "id run_id observed_at",
  observation: "source_listing_id page_id source_id",
  brand_plan: "month expected brand_id countries",
  country_plan: "month expected brand_id country_id",
  segment: "status capped month",
};
async function readPermissions(db) {
  const { rows } = await db.query(`SELECT key AS name, bool_and(coalesce(has_column_privilege(current_user,
    to_regclass('aw_leparking.' || key), col, 'SELECT'), false)) AS permitted
    FROM jsonb_each_text($1::jsonb) CROSS JOIN LATERAL unnest(string_to_array(value, ' ')) col GROUP BY key`,
    [JSON.stringify(auxiliaryColumns)]);
  return Object.fromEntries(rows.map(row => [row.name, row.permitted === true]));
}

// Each expression is evaluated by PostgreSQL before a date can lose microseconds in JS.
function ageBucket(column) {
  return `CASE WHEN ${column} IS NULL THEN 'missing' WHEN ${column} > at THEN 'future'
    WHEN ${column} >= at - interval '1 day' THEN 'within1Day'
    WHEN ${column} >= at - interval '7 days' THEN 'within7Days'
    WHEN ${column} >= at - interval '30 days' THEN 'within30Days' ELSE 'over30Days' END`;
}
const population = `WITH clock AS (SELECT $1::timestamptz at),
  classified AS (SELECT source_listing_id, eligible, last_seen, price_eur, brand_key, model_key, fuel_key,
    country_code, year, mileage_km, region, postal_code, engine, country, images, seller_site, first_seen, published_on, at, CASE
    WHEN source_listing_id !~ '^[A-Z0-9]{8}$' THEN 'invalid_identity'
    WHEN NOT eligible THEN 'ineligible_link'
    WHEN last_seen < $2::timestamptz THEN 'before_grant'
    WHEN last_seen > at THEN 'future_observation'
    WHEN last_seen < at - $3::int * interval '1 second' THEN 'retention_expired'
    END reason FROM aw_leparking.catalog_current c CROSS JOIN clock
    WHERE at < $4::timestamptz)`;

// Only select features used by the counters. Never select titles, identities or URLs.
function projection(permissions, hasRun) {
  const catalogFields = `SELECT c.source_listing_id, c.last_seen, c.price_eur, c.brand_key, c.model_key, c.fuel_key, c.country_code, c.year, c.mileage_km,
    c.price_eur::bigint * 100 AS price_minor,
    nullif(trim(c.region),'-') <> '' AS has_region, nullif(trim(c.postal_code),'-') <> '' AS has_postal_code,
    c.engine ~* '\\m[1-9][0-9]{0,3}([.,][0-9]+)?[[:space:]]*(kw|ch|ps|hp|bhp)\\M' AS power,
    c.engine IS NOT NULL AND trim(c.engine) NOT IN ('','-') AS has_engine,
    c.country IS NOT NULL AND trim(c.country) NOT IN ('','-') AS has_country_text,
    cardinality(c.images) kept, c.seller_site,
    ${ageBucket("c.first_seen")} first_age, ${ageBucket("c.last_seen")} last_age,
    ${ageBucket("c.published_on")} published_age
    FROM classified c WHERE c.reason IS NULL OFFSET 0`;
  // Reduce photo arrays before joining the two narrow projections. The unique
  // listing key guarantees at most one matching observation per offer.
  return `SELECT c.brand_key, c.model_key, c.fuel_key, c.country_code, c.year, c.mileage_km,
    c.price_minor, c.has_region, c.has_postal_code, c.power, c.has_engine, c.has_country_text,
    c.kept, c.seller_site, c.first_age, c.last_age, c.published_age,
    ${permissions.catalogue ? "o.aligned IS TRUE AS aligned, o.currency, o.raw_photos, o.anomalies" :
      "false AS aligned, NULL::text currency, NULL::int raw_photos, NULL::int anomalies"},
    ${hasRun ? "latest.source_listing_id IS NOT NULL" : "NULL::boolean"} AS reviewed
    FROM (${catalogFields}) c
    ${permissions.catalogue ? `LEFT JOIN (
      SELECT true aligned, source_listing_id, last_seen, price_eur, currency, cardinality(photos) raw_photos, anomalies
      FROM aw_leparking.catalogue WHERE source_id='src_leparking_fr' OFFSET 0
    ) o ON o.source_listing_id=c.source_listing_id AND o.last_seen=c.last_seen
      AND o.price_eur IS NOT DISTINCT FROM c.price_eur` : ""}
    ${hasRun ? `LEFT JOIN (SELECT DISTINCT o.source_listing_id FROM aw_leparking.observation o
      JOIN aw_leparking.page p ON p.id=o.page_id
      WHERE p.run_id=$5 AND p.observed_at <= $1 AND o.source_id='src_leparking_fr') latest ON latest.source_listing_id=c.source_listing_id` : ""}`;
}

function increment(counts, key, amount = 1) {
  counts[key] = (counts[key] ?? 0) + amount;
}
const fieldNames = ["price", "priceEur", "currency", "year", "mileage", "saleCountry", "rawCountry", "photo",
  "postalCode", "region", "fuel", "publishedOn", "enginePower", "customsOrigin", "transportCost",
  "taxCost", "complianceCost", "registrationCost", "co2", "mass", "firstRegistrationDate"];
function group() {
  const fields = Object.fromEntries(fieldNames.map(key => [key, { denominator: 0, populated: 0, valid: 0, invalid: 0, missing: 0, unavailable: 0 }]));
  return { offers: 0, fields };
}
function aggregate(group, states) {
  group.offers++;
  for (const [key, counts] of Object.entries(group.fields)) {
    const status = states[key] ?? "missing";
    counts.denominator++;
    counts[status]++;
    if (status === "valid" || status === "invalid") counts.populated++;
  }
}
function subgroup(groups, key) {
  if (!groups.has(key)) groups.set(key, group());
  return groups.get(key);
}
// Only groups with five or more qualified offers get an individual result.
const minimumGroupSize = 5;
function publishGroups(groups) {
  const result = {};
  for (const [key, current] of groups) {
    if (current.offers >= minimumGroupSize) {
      result[key] = current;
      continue;
    }
    const small = result.small ??= group();
    small.offers += current.offers;
    for (const name of fieldNames) {
      for (const [counter, value] of Object.entries(current.fields[name])) {
        small.fields[name][counter] += value;
      }
    }
  }
  return result;
}
// Never echo arbitrary site/brand strings, even if they look like hostnames.
function alias(map, value, prefix) {
  if (!value) return "unknown";
  if (!map.has(value)) map.set(value, prefix + (map.size + 1));
  return map.get(value);
}
async function collectionPlan(db, permissions, at) {
  const plan = {};
  const month = "month=date_trunc('month',$1::timestamptz)::date";
  for (const table of ["brand_plan", "country_plan"]) {
    plan[table] = permissions[table] ? (await db.query(`SELECT count(*)::int entries, sum(expected)::float8 expected
      FROM aw_leparking.${table} WHERE ${month}`, [at])).rows[0] : unavailable;
  }
  plan.countryCoverage = unavailable;
  if (permissions.brand_plan && permissions.country_plan) {
    // The collector persists a JSON object keyed by country facet ID for each planned brand.
    const { rows } = await db.query(`WITH targets AS (
      SELECT b.month, b.brand_id, country_id FROM aw_leparking.brand_plan b
      CROSS JOIN LATERAL jsonb_object_keys(b.countries) country_id WHERE ${month})
      SELECT count(*)::int AS targeted, count(p.country_id)::int AS planned
      FROM targets t LEFT JOIN aw_leparking.country_plan p USING(month,brand_id,country_id)`, [at]);
    plan.countryCoverage = rows[0];
  }
  plan.segments = unavailable;
  if (permissions.segment) {
    const { rows } = await db.query(`SELECT CASE WHEN status IN ('pending','active','empty_page','repeated_page',
      'partial_pagination','capped','complete','split','done') THEN status ELSE 'other' END status,
      count(*)::int segments, count(*) FILTER(WHERE capped)::int capped
      FROM aw_leparking.segment WHERE ${month} GROUP BY 1 ORDER BY 1`, [at]);
    const total = sum(rows.map(r => r.segments)), capped = sum(rows.map(r => r.capped));
    plan.segments = { total, capped, cappedShare: total ? capped / total : null, byStatus: rows };
  }
  return plan;
}

async function inspectSnapshot(db) {
  if (db.getTransactionStatus() !== "T") throw Error("unsafe_transaction");
  const identity = (await db.query(`SELECT current_database() db, current_user role, session_user login,
    current_setting('transaction_read_only') ro, current_setting('transaction_isolation') iso,
    to_char(transaction_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS instant`)).rows[0];
  if (identity.ro !== "on" || identity.iso !== "repeatable read") throw Error("unsafe_transaction");
  if (identity.db !== "autoworld" || !readers.includes(identity.role) || identity.login !== identity.role) throw Error("unexpected_database_identity");
  return identity.instant;
}

export async function measure(db, registry) {
  const started = performance.now();
  const at = await inspectSnapshot(db);
  const { catalogGrant } = await import("../packages/source-registry/bin/leparking-catalog-grant.mjs");
  const grant = catalogGrant(registry, new Date(at).toISOString());
  if (!grant || registry.sourceId !== source) throw Error("leparking_not_admitted");
  const maxYear = Number(at.slice(0, 4)) + 1;
  const params = [at, grant.valid_from, Math.min(2592000, grant.seconds), grant.valid_until];
  const permissions = await readPermissions(db);
  const excludedRows = (await db.query(`${population} SELECT reason, count(*)::int n FROM classified
    WHERE reason IS NOT NULL GROUP BY reason`, params)).rows;
  const excluded = Object.fromEntries(excludedRows.map(r => [r.reason, r.n]));
  const latestRun = permissions.run && permissions.page && permissions.observation ?
    (await db.query("SELECT id FROM aw_leparking.run WHERE status='complete' AND started_at <= $1 ORDER BY started_at DESC, id DESC LIMIT 1", [at])).rows[0]?.id : null;
  const refresh = permissions.catalog_refresh_metrics ? (await db.query(`SELECT
    extract(epoch FROM collected-displayed)::float8 AS "lagSeconds",
    extract(epoch FROM $1::timestamptz-collected)::float8 AS "collectionAgeSeconds",
    current_rows::int AS "currentRows", choices_rows::int AS "choicesRows" FROM aw_leparking.catalog_refresh_metrics`, [at])).rows[0] : unavailable;
  const plan = await collectionPlan(db, permissions, at);
  await db.query(`DECLARE offers NO SCROLL CURSOR FOR ${population} ${projection(permissions, !!latestRun)}`,
    latestRun ? [...params, latestRun] : params);
  const all = group(), sellers = new Map(), segments = new Map(), brands = new Map(), sites = new Map();
  const scenarios = intents.map(intent => ({ id: intent.id, candidateOffers: 0, rejected: {}, distinctVehicles: "unmeasured" }));
  const freshness = { firstSeen: {}, lastSeen: {}, publishedOn: {} };
  const photos = { rawReferences: 0, admittedReferencesOnAlignedOffers: 0, admittedReferences: 0, alignedOffers: 0, unavailableOffers: 0 };
  const anomalies = { measuredOffers: 0, missingOffers: 0, unavailableOffers: 0, total: 0 };
  const sightings = { seenInLatestRun: 0, retainedNotSeenInLatestRun: 0, unknown: 0 };
  while (true) {
    const { rows } = await db.query("FETCH FORWARD 512 FROM offers");
    if (!rows.length) break;
    for (const row of rows) {
      const currency = textValue(row.currency);
      const saleCountry = textValue(row.country_code);
      const price = row.price_minor == null ? null : Number(row.price_minor);
      const states = {
        price: row.aligned ? state(price, currency === "EUR") : unavailable,
        priceEur: state(price),
        currency: row.aligned ? state(currency, supportedCurrency(currency)) : unavailable,
        year: state(row.year, row.year >= 1886 && row.year <= maxYear),
        mileage: state(row.mileage_km, row.mileage_km >= 0),
        saleCountry: state(saleCountry, iso2(saleCountry)), rawCountry: row.has_country_text ? "valid" : "missing",
        postalCode: row.has_postal_code ? "valid" : "missing", region: row.has_region ? "valid" : "missing",
        fuel: state(textValue(row.fuel_key)), publishedOn: row.published_age === "future" ? "invalid" : row.published_age === "missing" ? "missing" : "valid",
        enginePower: row.has_engine ? (row.power ? "valid" : "invalid") : "missing",
        photo: row.kept ? "valid" : row.aligned && row.raw_photos ? "invalid" : row.aligned ? "missing" : unavailable,
      };
      aggregate(all, states);
      const brand = alias(brands, textValue(row.brand_key), "brand");
      const market = states.saleCountry === "valid" ? saleCountry : "unknown";
      aggregate(subgroup(segments, market + "/" + brand), states);
      aggregate(subgroup(sellers, alias(sites, textValue(row.seller_site)?.toLowerCase(), "site")), states);
      increment(freshness.firstSeen, row.first_age);
      increment(freshness.lastSeen, row.last_age);
      increment(freshness.publishedOn, row.published_age);
      photos.admittedReferences += row.kept;
      if (row.aligned) {
        photos.alignedOffers++;
        photos.rawReferences += row.raw_photos ?? 0;
        photos.admittedReferencesOnAlignedOffers += row.kept;
      } else photos.unavailableOffers++;
      if (!row.aligned) anomalies.unavailableOffers++;
      else if (row.anomalies == null) anomalies.missingOffers++;
      else { anomalies.measuredOffers++; anomalies.total += row.anomalies; }
      increment(sightings, row.reviewed === null ? "unknown" : row.reviewed ? "seenInLatestRun" : "retainedNotSeenInLatestRun");
      const mapped = { sale_country: saleCountry, price_amount_minor: states.price === "valid" ? price : null,
        price_currency: currency, year: row.year, mileage_km: row.mileage_km, brand: row.brand_key, model: row.model_key, fuel: row.fuel_key };
      for (const [i, intent] of intents.entries()) {
        const reason = buyerRejection(mapped, intent, maxYear);
        if (reason) increment(scenarios[i].rejected, reason === "price_missing_or_invalid" && states.price === unavailable ? "price_unverifiable" : reason);
        else scenarios[i].candidateOffers++;
      }
    }
  }
  const excludedRecords = sum(Object.values(excluded));
  for (const scenario of scenarios) scenario.denominator = all.offers;
  return { source, asOf: at, registryRevision: registry.revisions.at(-1).revision, durationMs: Math.round(performance.now()-started),
    counts: { inputRecords: all.offers + excludedRecords, excludedRecords, excluded, admittedSourceOffers: all.offers, qualifiedSourceOffers: all.offers,
      exactRepeatRows: 0, additionalRowsForOffer: 0, conflictingOffers: 0, uniqueVehicles: "unmeasured" },
    permissions, fields: all.fields, freshness, refresh, sightings, photos, anomalies, plan,
    segments: publishGroups(segments), sellerSites: publishGroups(sellers), intents: scenarios, eightOfTenDistinctVehicleTarget: "not_evaluated" };
}

export async function run(db) {
  await db.query("BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ");
  try {
    await db.query(`SET LOCAL work_mem='32MB'; SET LOCAL cursor_tuple_fraction=1; SET LOCAL max_parallel_workers_per_gather=0; SET LOCAL search_path=pg_catalog; SET LOCAL timezone='UTC'; SET LOCAL statement_timeout='15s';
      SET LOCAL lock_timeout='1s'; SET LOCAL idle_in_transaction_session_timeout='15s'; SET LOCAL transaction_timeout='5min'`);
    return await measure(db, JSON.parse(await readFile(registryFile)));
  } finally { await db.query("ROLLBACK"); }
}
// The catalogue unit receives its libpq service file through systemd LoadCredential.
// node-postgres does not parse that format. Parse only one allowed reader profile,
// inside this process boundary; never forward parser/driver diagnostics to stdout.
function connectionOptions() {
  let ssl;
  let host = process.env.PGHOST, port = process.env.PGPORT, password, user = reader;
  if (process.env.PGSERVICEFILE) {
    const profile = JSON.parse(execFileSync("/usr/bin/python3", ["-I", "-c", `
import configparser, json, os, sys
config = configparser.ConfigParser(interpolation=None)
config.read(os.environ["PGSERVICEFILE"], encoding="utf-8")
names = [name for name in config.sections() if name in json.loads(sys.argv[1])]
name, = names
profile = config[name]
print(json.dumps(dict(profile=name, **{key: profile.get(key) for key in ("host", "port", "dbname", "user", "password", "passfile", "sslmode")})))
`, JSON.stringify(readers)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 3000 }));
    if (!readers.includes(profile.user) || profile.profile !== profile.user || profile.dbname !== "autoworld") throw Error("unexpected_database_identity");
    ({ host, port, password, user } = profile);
    if (user === dedicatedReader) {
      if (!["disable", "verify-full"].includes(profile.sslmode)) throw Error("invalid_invocation");
      ssl = profile.sslmode === "verify-full";
    }
    if (!host?.startsWith("/") && !["127.0.0.1", "localhost", "::1"].includes(host)) throw Error("invalid_invocation");
    if (profile.passfile) process.env.PGPASSFILE = profile.passfile;
  }
  if (!host || !port || process.argv.length !== 2) throw Error("invalid_invocation");
  return { host, port: Number(port), database: "autoworld", user, password,
    ssl,
    application_name: "useful-inventory-leparking", connectionTimeoutMillis: 3000 };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let db;
  try {
    db = new Client(connectionOptions());
    db.on("error", () => {}); // The next query fails without exposing driver diagnostics.
    await db.connect();
    console.log(JSON.stringify(await run(db)));
  } catch (error) {
    const known = ["invalid_invocation", "unsafe_transaction", "unexpected_database_identity", "leparking_not_admitted"];
    console.error(known.includes(error.message) ? error.message : "leparking_measure_failed");
    process.exitCode = 1;
  } finally { await db?.end(); }
}
