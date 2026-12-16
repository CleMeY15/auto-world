import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { buyerIntents, buyerRejection } from "./useful-inventory-baseline.mjs";
import { completeCounters } from "./useful-inventory-compare.mjs";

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
const supportedCurrencies = ["EUR", "USD", "KRW"];
const iso2 = value => /^[A-Z]{2}$/u.test(value);
const state = (value, valid = true) => value == null ? "missing" : valid ? "valid" : "invalid";

const auxiliaryColumns = {
  catalogue: "source_id source_listing_id last_seen price_eur currency photos anomalies",
  catalog_refresh_metrics: "collected displayed current_rows choices_rows",
  sweep: "id status finished_at",
  "listing.sightings": "source_id source_listing_id sweep_cycle",
  "listing.withdrawals": "source_id source_listing_id withdrawn_at",
  "listing.history": "source_id source_listing_id page_id",
  page: "id observed_at",
  observation: "source_listing_id page_id source_id price_eur currency",
  brand_plan: "month expected brand_id countries",
  country_plan: "month expected brand_id country_id",
  segment: "status capped month",
};
async function readPermissions(db) {
  const { rows } = await db.query(`SELECT key AS name, bool_and(coalesce(has_column_privilege(current_user,
    a.attrelid, a.attnum, 'SELECT'), false)) AS permitted
    FROM jsonb_each_text($1::jsonb) CROSS JOIN LATERAL unnest(string_to_array(value, ' ')) col
    LEFT JOIN pg_attribute a ON a.attrelid=to_regclass('aw_leparking.' || split_part(key,'.',1))
      AND a.attname=col AND NOT a.attisdropped GROUP BY key`,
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
function population(withdrawals) {
  return `WITH clock AS (SELECT $1::timestamptz at),
  classified AS (SELECT c.source_listing_id, eligible, c.last_seen, price_eur, brand_key, model_key, fuel_key,
    country_code, year, mileage_km, region, postal_code, engine, country, images, seller_site, c.first_seen, published_on, at, CASE
    WHEN c.source_listing_id !~ '^[A-Z0-9]{8}$' THEN 'invalid_identity'
    WHEN NOT eligible THEN 'ineligible_link'
    ${withdrawals ? "WHEN l.withdrawn_at IS NOT NULL THEN 'withdrawn'" : ""}
    WHEN c.last_seen < $2::timestamptz THEN 'before_grant'
    WHEN c.last_seen > at THEN 'future_observation'
    WHEN c.last_seen < at - $3::int * interval '1 second' THEN 'retention_expired'
    END reason FROM aw_leparking.catalog_current c CROSS JOIN clock
    ${withdrawals ? `LEFT JOIN aw_leparking.listing l ON l.withdrawn_at IS NOT NULL AND l.source_id='src_leparking_fr'
      AND l.source_listing_id=c.source_listing_id COLLATE "default"` : ""}
    WHERE at < $4::timestamptz)`;
}

const maxOffers = 2100000;
// A temporary 1-based position in this snapshot's unique "C" order. All three
// cursors number the complete projection, before exclusions or alignment.
// No source identifier, page UUID or timestamp crosses the connection.
const slot = "(row_number() OVER (ORDER BY source_listing_id))::int";
const numberedKeys = `SELECT source_listing_id, last_seen, price_eur, reason, ${slot} slot
  FROM (SELECT source_listing_id,last_seen,price_eur,reason FROM classified OFFSET 0) keys`;

async function previousPrices(db, params, withdrawals) {
  // Rank the small page table once. Stream the unsorted joins, keeping the
  // maximum (observed_at, id) for each offer in bounded memory. A missing or
  // non-EUR price still wins its rank and must not expose an older price.
  const rank = new Float64Array(maxOffers+1);
  const price = new Int32Array(maxOffers+1);
  await db.query(`DECLARE versions NO SCROLL CURSOR FOR ${population(false)}
    SELECT current_version.slot, p.precedence,
      CASE WHEN trim(h.currency)='EUR' THEN h.price_eur END AS price
    FROM aw_leparking.observation h
    JOIN (SELECT id, observed_at, (row_number() OVER (ORDER BY observed_at,id))::float8 precedence
      FROM aw_leparking.page WHERE observed_at >= $2::timestamptz) p ON p.id=h.page_id
    JOIN (SELECT s.slot, l.source_listing_id, capture.observed_at
      FROM (${numberedKeys}) s JOIN aw_leparking.listing l
        ON l.source_id='src_leparking_fr' AND l.source_listing_id=s.source_listing_id COLLATE "default"
      JOIN aw_leparking.page capture ON capture.id=l.page_id
      WHERE s.reason IS NULL AND s.price_eur IS NOT NULL AND capture.observed_at<=s.last_seen
        ${withdrawals ? "AND l.withdrawn_at IS NULL" : ""} OFFSET 0
    ) current_version ON current_version.source_listing_id=h.source_listing_id
    WHERE h.source_id='src_leparking_fr' AND p.observed_at<current_version.observed_at`, params);
  for await (const rows of batches(db, "versions")) {
    for (const row of rows) {
      if (row.precedence > rank[row.slot]) {
        rank[row.slot] = row.precedence;
        price[row.slot] = row.price ?? 0; // 001 constrains a present price to positive integers.
      }
    }
  }
  return { rank, price };
}

// Reduce photo arrays before joining. Keep a bounded currency code per
// position, even if the source supplies a different invalid string every time.
const currencyValues = [undefined, null, ...supportedCurrencies, "other"];
async function alignedOffers(db, params) {
  const currency = new Uint8Array(maxOffers+1);
  const photos = new Int32Array(maxOffers+1);
  const anomalies = new Float64Array(maxOffers+1);
  await db.query(`DECLARE aligned NO SCROLL CURSOR FOR ${population(false)}
    SELECT c.slot, o.currency, o.raw_photos, o.anomalies
    FROM (${numberedKeys}) c JOIN (
      SELECT source_listing_id,last_seen,price_eur,currency,cardinality(photos) raw_photos,anomalies
      FROM aw_leparking.catalogue WHERE source_id='src_leparking_fr' OFFSET 0
    ) o ON o.source_listing_id=c.source_listing_id COLLATE "default" AND o.last_seen=c.last_seen
      AND o.price_eur IS NOT DISTINCT FROM c.price_eur
    WHERE c.reason IS NULL`, params);
  for await (const rows of batches(db, "aligned")) {
    for (const row of rows) {
      // Undefined means unaligned, null means aligned but missing.
      const index = currencyValues.indexOf(textValue(row.currency));
      currency[row.slot] = index < 0 ? currencyValues.length-1 : index;
      photos[row.slot] = row.raw_photos ?? 0;
      anomalies[row.slot] = row.anomalies ?? NaN;
    }
  }
  return { currency, photos, anomalies };
}

function projection(permissions, latestSweep, history) {
  const withdrawals = permissions["listing.withdrawals"];
  return `SELECT c.brand_key,c.model_key,c.fuel_key,c.country_code,c.year,c.mileage_km,
    c.price_eur::bigint * 100 AS price_minor,
    nullif(trim(c.region),'-') <> '' AS has_region, nullif(trim(c.postal_code),'-') <> '' AS has_postal_code,
    c.engine ~* '\\m[1-9][0-9]{0,3}([.,][0-9]+)?[[:space:]]*(kw|ch|ps|hp|bhp)\\M' AS power,
    c.engine IS NOT NULL AND trim(c.engine) NOT IN ('','-') AS has_engine,
    c.country IS NOT NULL AND trim(c.country) NOT IN ('','-') AS has_country_text,
    c.kept, c.seller_site, c.slot,
    ${ageBucket("c.first_seen")} first_age, ${ageBucket("c.last_seen")} last_age,
    ${ageBucket("c.published_on")} published_age,
    ${latestSweep ? `CASE WHEN l.sweep_cycle IS NULL THEN 'neverSeenInSweep'
      WHEN l.sweep_cycle > $5::bigint THEN 'overwrittenByLaterSweep'
      WHEN l.sweep_cycle = $5 THEN 'seenInLatestSweep' ELSE 'retainedNotSeenInLatestSweep' END` : "'unknown'"} AS sighting
    ${history ? ", c.last_seen>=capture.observed_at AS coherent, c.last_seen>capture.observed_at AS reread" : ""}
    FROM (SELECT ${permissions.catalogue ? slot : "NULL::int"} slot, *
      FROM (SELECT source_listing_id,price_eur,brand_key,model_key,fuel_key,country_code,year,mileage_km,
        region,postal_code,engine,country,cardinality(images) kept,seller_site,first_seen,last_seen,published_on,at,reason
        FROM classified OFFSET 0) reduced
    ) c
    ${latestSweep || history || withdrawals ? `LEFT JOIN aw_leparking.listing l
      ON l.source_id='src_leparking_fr' AND l.source_listing_id=c.source_listing_id COLLATE "default"` : ""}
    ${history ? "LEFT JOIN aw_leparking.page capture ON capture.id=l.page_id" : ""}
    WHERE c.reason IS NULL ${withdrawals ? "AND l.withdrawn_at IS NULL" : ""}`;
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
  for (const key of fieldNames) {
    const counts = group.fields[key];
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
function mergeSmallBuckets(buckets) {
  const result = {};
  for (const [name, n] of Object.entries(buckets)) increment(result, n < minimumGroupSize ? "small" : name, n);
  return result;
}

async function countWithdrawals(db, at) {
  const { rows } = await db.query(`SELECT ${ageBucket("withdrawn_at")} age, count(*)::int n
    FROM aw_leparking.listing CROSS JOIN (SELECT $1::timestamptz at) clock
    WHERE source_id='src_leparking_fr' AND withdrawn_at IS NOT NULL GROUP BY 1`, [at]);
  return { total: sum(rows.map(r => r.n)), byAge: mergeSmallBuckets(Object.fromEntries(rows.map(r => [r.age, r.n]))) };
}

// An identical reread advances last_seen without creating a new version.
function countPriceChange(counts, current, row, versions) {
  if (!current || !row.coherent) return counts.unknown++;
  if (!versions.rank[row.slot]) return increment(counts, row.reread ? "unchanged" : "singleObservation");
  const previous = versions.price[row.slot];
  if (!previous) return counts.unknown++;
  if (current === previous) return counts.unchanged++;
  increment(counts, current < previous ? "decrease" : "increase");
  const magnitude = Math.abs(current - previous) * 100;
  increment(counts.relative, magnitude < 5 * previous ? "under5" : magnitude < 10 * previous ? "from5To10" :
    magnitude < 20 * previous ? "from10To20" : "atLeast20");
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

async function checkVolume(db, permissions) {
  // Count at most one row beyond each ceiling, in the reader's own snapshot.
  const exceeds = async (relation, limit) => (await db.query(
    `SELECT EXISTS (SELECT 1 FROM aw_leparking.${relation} OFFSET ${limit}) AS exceeded`
  )).rows[0].exceeded;
  if (await exceeds("catalog_current", maxOffers)) throw Error("inventory_volume_exceeded");
  if (!permissions.observation) return;
  const { rows } = await db.query("SELECT pg_total_relation_size('aw_leparking.observation') > 4300000000 AS exceeded");
  if (rows[0].exceeded || await exceeds("observation", 6300000)) throw Error("inventory_volume_exceeded");
}

async function* batches(db, cursor) {
  while (true) {
    const { rows } = await db.query(`FETCH FORWARD 512 FROM ${cursor}`);
    if (!rows.length) break;
    yield rows;
  }
  await db.query(`CLOSE ${cursor}`);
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
  await checkVolume(db, permissions);
  const sightingsAllowed = permissions.sweep && permissions["listing.sightings"];
  const latestSweep = sightingsAllowed ? (await db.query(`SELECT id, extract(epoch FROM $1::timestamptz-finished_at)::float8 AS age FROM aw_leparking.sweep
    WHERE status='complete' AND finished_at <= $1 ORDER BY finished_at DESC,id DESC LIMIT 1`, [at])).rows[0] : null;
  const history = permissions.catalogue && permissions["listing.history"] && permissions.page && permissions.observation;
  const withdrawalsAllowed = permissions["listing.withdrawals"];
  const withdrawals = withdrawalsAllowed ? await countWithdrawals(db, at) : unavailable;
  const excludedRows = (await db.query(`${population(withdrawalsAllowed)}
    SELECT reason, count(*)::int n FROM classified WHERE reason IS NOT NULL GROUP BY reason`, params)).rows;
  const excluded = Object.fromEntries(excludedRows.map(r => [r.reason, r.n]));
  const refresh = permissions.catalog_refresh_metrics ? (await db.query(`SELECT
    extract(epoch FROM collected-displayed)::float8 AS "lagSeconds",
    extract(epoch FROM $1::timestamptz-collected)::float8 AS "collectionAgeSeconds",
    current_rows::int AS "currentRows", choices_rows::int AS "choicesRows" FROM aw_leparking.catalog_refresh_metrics`, [at])).rows[0] : unavailable;
  const plan = await collectionPlan(db, permissions, at);
  const all = group(), sellers = new Map(), segments = new Map(), brands = new Map(), sites = new Map();
  const scenarios = intents.map(intent => ({ id: intent.id, candidateOffers: 0, rejected: {}, distinctVehicles: "unmeasured" }));
  const freshness = { firstSeen: {}, lastSeen: {}, publishedOn: {} };
  const photos = { rawReferences: 0, admittedReferencesOnAlignedOffers: 0, admittedReferences: 0, alignedOffers: 0, unavailableOffers: 0 };
  const anomalies = { measuredOffers: 0, missingOffers: 0, unavailableOffers: 0, total: 0 };
  const sightings = sightingsAllowed ? { seenInLatestSweep: 0, retainedNotSeenInLatestSweep: 0,
    neverSeenInSweep: 0, overwrittenByLaterSweep: 0, unknown: 0, sweepAgeSeconds: latestSweep?.age ?? null } : unavailable;
  const priceChanges = history ? { decrease: 0, increase: 0, unchanged: 0, singleObservation: 0, unknown: 0, relative: {} } : unavailable;
  // Favor scans over millions of scattered probes. The qualified subset
  // is routinely much larger than the planner estimates for the CASE.
  await db.query("SET LOCAL enable_nestloop=off; SET LOCAL enable_mergejoin=off");
  const aligned = permissions.catalogue ? await alignedOffers(db, params) : null;
  const versions = history ? await previousPrices(db, params, withdrawalsAllowed) : null;
  await db.query(`DECLARE offers NO SCROLL CURSOR FOR ${population(false)} ${projection(permissions, latestSweep, history)}`,
    latestSweep ? [...params, latestSweep.id] : params);
  for await (const rows of batches(db, "offers")) {
    for (const row of rows) {
      const currency = currencyValues[aligned?.currency[row.slot]];
      const verified = currency !== undefined;
      const rawPhotos = verified ? aligned.photos[row.slot] : 0;
      const saleCountry = textValue(row.country_code);
      const price = row.price_minor == null ? null : Number(row.price_minor);
      const states = {
        price: verified ? state(price, currency === "EUR") : unavailable,
        priceEur: state(price),
        currency: verified ? state(currency, supportedCurrencies.includes(currency)) : unavailable,
        year: state(row.year, row.year >= 1886 && row.year <= maxYear),
        mileage: state(row.mileage_km, row.mileage_km >= 0),
        saleCountry: state(saleCountry, iso2(saleCountry)), rawCountry: row.has_country_text ? "valid" : "missing",
        postalCode: row.has_postal_code ? "valid" : "missing", region: row.has_region ? "valid" : "missing",
        fuel: state(textValue(row.fuel_key)), publishedOn: row.published_age === "future" ? "invalid" : row.published_age === "missing" ? "missing" : "valid",
        enginePower: row.has_engine ? (row.power ? "valid" : "invalid") : "missing",
        photo: row.kept ? "valid" : verified && rawPhotos ? "invalid" : verified ? "missing" : unavailable,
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
      if (verified) {
        photos.alignedOffers++;
        photos.rawReferences += rawPhotos;
        photos.admittedReferencesOnAlignedOffers += row.kept;
      } else photos.unavailableOffers++;
      if (!verified) anomalies.unavailableOffers++;
      else if (Number.isNaN(aligned.anomalies[row.slot])) anomalies.missingOffers++;
      else { anomalies.measuredOffers++; anomalies.total += aligned.anomalies[row.slot]; }
      if (sightingsAllowed) increment(sightings, row.sighting);
      if (history) countPriceChange(priceChanges, states.price === "valid" ? price / 100 : null, row, versions);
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
  if (history) priceChanges.relative = mergeSmallBuckets(priceChanges.relative);
  return completeCounters({ schemaVersion: 1, source, asOf: at, registryRevision: registry.revisions.at(-1).revision, durationMs: Math.round(performance.now()-started),
    counts: { inputRecords: all.offers + excludedRecords, excludedRecords, excluded, admittedSourceOffers: all.offers, qualifiedSourceOffers: all.offers,
      exactRepeatRows: 0, additionalRowsForOffer: 0, conflictingOffers: 0, uniqueVehicles: "unmeasured" },
    permissions, fields: all.fields, freshness, refresh, sightings, withdrawals, priceChanges, photos, anomalies, plan,
    segments: publishGroups(segments), sellerSites: publishGroups(sellers), intents: scenarios, eightOfTenDistinctVehicleTarget: "not_evaluated" });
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
    const known = ["invalid_invocation", "unsafe_transaction", "unexpected_database_identity", "leparking_not_admitted", "inventory_volume_exceeded"];
    console.error(known.includes(error.message) ? error.message : "leparking_measure_failed");
    process.exitCode = 1;
  } finally { await db?.end(); }
}
