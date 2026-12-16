import { readFile } from "node:fs/promises";
import { buyerIntents } from "./useful-inventory-baseline.mjs";

const source = "src_leparking_fr";
const missing = "not_comparable";
const fields = "price priceEur currency year mileage saleCountry rawCountry photo postalCode region fuel publishedOn enginePower customsOrigin transportCost taxCost complianceCost registrationCost co2 mass firstRegistrationDate";
const states = "denominator populated valid invalid missing unavailable";
const ages = "within1Day within7Days within30Days over30Days future missing";
const exclusions = "invalid_identity ineligible_link withdrawn before_grant future_observation retention_expired";
const rejections = "sale_country_unknown sale_country_mismatch price_missing_or_invalid price_unverifiable currency_mismatch_no_conversion over_budget year_not_satisfied mileage_not_satisfied brand_mismatch model_mismatch fuel_not_satisfied";
const relative = "under5 from5To10 from10To20 atLeast20 small";
const statuses = "pending active empty_page repeated_page partial_pagination capped complete split done other".split(" ");
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const count = n => Number.isSafeInteger(n) && n >= 0;
const mapKeys = (keys, fn) => Object.fromEntries(keys.map(key => [key, fn(key)]));
const present = (names, a, b) => names.split(" ").filter(key => Object.hasOwn(a ?? {}, key) || Object.hasOwn(b ?? {}, key));

// Complete only the closed dictionaries of measured sections. Legacy omissions,
// unavailable sections, null values and open-ended groups carry no implied zero.
export function completeCounters(report) {
  if (report.schemaVersion !== 1) return report;
  const fill = (names, values) => isRecord(values)
    ? { ...mapKeys(names.split(" "), () => 0), ...values } : values;
  const segments = report.plan?.segments;
  const rows = segments?.byStatus;
  return {
    ...report,
    counts: { ...report.counts, excluded: fill(exclusions, report.counts.excluded) },
    freshness: mapKeys(["firstSeen", "lastSeen", "publishedOn"], key => fill(ages, report.freshness[key])),
    intents: report.intents.map(intent => ({ ...intent, rejected: fill(rejections, intent.rejected) })),
    withdrawals: isRecord(report.withdrawals) ? { ...report.withdrawals,
      byAge: fill(ages + " small", report.withdrawals.byAge) } : report.withdrawals,
    priceChanges: isRecord(report.priceChanges) ? { ...report.priceChanges,
      relative: fill(relative, report.priceChanges.relative) } : report.priceChanges,
    plan: Array.isArray(rows) ? { ...report.plan, segments: { ...segments,
      byStatus: statuses.map(status => rows.find(row => row.status === status) ?? { status, segments: 0, capped: 0 }),
    } } : report.plan,
  };
}

function provenance(report) {
  const { asOf, registryRevision } = report;
  if ((asOf !== undefined && (typeof asOf !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/u.test(asOf) || !Number.isFinite(Date.parse(asOf)))) ||
      (registryRevision !== undefined && !count(registryRevision))) throw Error("incompatible_schema");
  return { asOf: asOf ?? null, registryRevision: registryRevision ?? null };
}

function validate(report) {
  if (report?.source !== source) throw Error("incompatible_source");
  // The original Le Parking envelope predates the explicit version.
  if (report.schema !== undefined || (report.schemaVersion !== undefined && report.schemaVersion !== 1) ||
      !count(report.counts?.inputRecords) || !count(report.counts?.qualifiedSourceOffers) ||
      !isRecord(report.fields) || !isRecord(report.freshness) || !isRecord(report.segments) ||
      (report.sellerSites !== undefined && !isRecord(report.sellerSites)) ||
      !Array.isArray(report.intents)) throw Error("incompatible_schema");
  for (const key of ["priceChanges", "withdrawals", "sightings", "refresh"]) {
    if (Object.hasOwn(report,key) && report[key] !== "unavailable" && !isRecord(report[key])) {
      throw Error("incompatible_schema");
    }
  }
  const ids = new Set();
  for (const intent of report.intents) {
    if (!buyerIntents.some(i => i.id === intent?.id) || ids.has(intent.id)) throw Error("incompatible_schema");
    ids.add(intent.id);
  }
}

function delta(a, b, baseA, baseB) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return missing;
  const points = count(baseA) && baseA > 0 && count(baseB) && baseB > 0
    ? Number((100 * (b / baseB - a / baseA)).toFixed(8)) : missing;
  return { value: b - a, points };
}

function counters(names, a, b, baseA, baseB) {
  return mapKeys(present(names, a, b), key => delta(a?.[key], b?.[key], baseA, baseB));
}

function coverage(a, b) {
  return mapKeys(present(fields, a, b), key => {
    const x = a?.[key], y = b?.[key];
    if (!isRecord(x) || !isRecord(y)) return missing;
    return counters(states, x, y, x.denominator, y.denominator);
  });
}

// Traversal order assigns brandN and siteN afresh in each report. Only pool
// published groups inside stable dimensions, keeping suppressed cells separate.
function pool(groups, sites) {
  const pools = new Map();
  for (const [label, group] of Object.entries(groups ?? {})) {
    const pattern = sites ? /^(?:site[1-9]\d*|unknown)$/u : /^(?:[A-Z]{2}|unknown)\/(?:brand[1-9]\d*|unknown)$/u;
    if ((label !== "small" && !pattern.test(label)) || !count(group?.offers) ||
        (label !== "small" && group.offers < 5) || !isRecord(group.fields)) throw Error("incompatible_schema");
    const key = label.replace(/(?:brand|site)\d+$/u, "published");
    if (!pools.has(key)) pools.set(key, []);
    pools.get(key).push(group);
  }
  return new Map(Array.from(pools, ([key, rows]) => {
    const sum = read => {
      const values = rows.map(read);
      return values.every(count) ? values.reduce((n, value) => n + value, 0) : null;
    };
    const names = fields.split(" ").filter(name => rows.some(row => row.fields[name]));
    return [key, { offers: sum(row => row.offers), groups: rows.length,
      fields: mapKeys(names, name => mapKeys(states.split(" "), state => sum(row => row.fields[name]?.[state]))) }];
  }));
}

function groups(a, b, baseA, baseB, sites = false) {
  const before = pool(a, sites), after = pool(b, sites);
  return mapKeys([...new Set([...before.keys(), ...after.keys()])].sort(), key => {
    const x = before.get(key), y = after.get(key);
    if (!x || !y) return missing;
    return { offers: delta(x.offers, y.offers, baseA, baseB), groups: delta(x.groups, y.groups),
      fields: coverage(x.fields, y.fields) };
  });
}

function intentions(a, b) {
  const ids = buyerIntents.map(i => i.id).filter(id => [...a, ...b].some(i => i.id === id));
  return mapKeys(ids, id => {
    const x = a.find(i => i.id === id), y = b.find(i => i.id === id);
    if (!x || !y) return missing;
    return { denominator: delta(x.denominator, y.denominator),
      candidateOffers: delta(x.candidateOffers, y.candidateOffers, x.denominator, y.denominator),
      rejected: counters(rejections, x.rejected, y.rejected, x.denominator, y.denominator) };
  });
}

function plan(a, b) {
  const x = a?.segments, y = b?.segments;
  const byStatus = mapKeys(statuses.filter(status => [x,y].some(s => s?.byStatus?.some(r => r.status === status))), status => {
    const left = x?.byStatus?.find(r => r.status === status), right = y?.byStatus?.find(r => r.status === status);
    return counters("segments capped", left, right, x?.total, y?.total);
  });
  return {
    brand_plan: counters("entries expected", a?.brand_plan, b?.brand_plan),
    country_plan: counters("entries expected", a?.country_plan, b?.country_plan),
    countryCoverage: counters("targeted planned", a?.countryCoverage, b?.countryCoverage,
      a?.countryCoverage?.targeted, b?.countryCoverage?.targeted),
    segments: { ...counters("total capped", x, y, x?.total, y?.total), byStatus },
  };
}

export function compareReports(a, b) {
  validate(a);
  validate(b);
  a = completeCounters(a);
  b = completeCounters(b);
  const x = a.counts, y = b.counts;
  const left = x.qualifiedSourceOffers, right = y.qualifiedSourceOffers;
  const wa = a.withdrawals, wb = b.withdrawals, pa = a.priceChanges, pb = b.priceChanges;
  const sweep = r => count(r.sightings?.seenInLatestSweep);
  const changes = p => count(p.decrease) && count(p.increase) ? p.decrease + p.increase : null;
  return {
    source, before: provenance(a), after: provenance(b),
    counts: { ...counters("inputRecords excludedRecords admittedSourceOffers qualifiedSourceOffers exactRepeatRows additionalRowsForOffer conflictingOffers",
      x, y, x.inputRecords, y.inputRecords),
      excluded: counters(exclusions, x.excluded, y.excluded, x.inputRecords, y.inputRecords) },
    fields: coverage(a.fields, b.fields),
    freshness: mapKeys(["firstSeen", "lastSeen", "publishedOn"], key =>
      counters(ages, a.freshness[key], b.freshness[key], left, right)),
    intents: intentions(a.intents, b.intents),
    segments: groups(a.segments, b.segments, left, right),
    sellerSites: groups(a.sellerSites, b.sellerSites, left, right, true),
    sightings: sweep(a) && sweep(b) ? {
      ...counters("seenInLatestSweep retainedNotSeenInLatestSweep neverSeenInSweep overwrittenByLaterSweep unknown",
        a.sightings, b.sightings, left, right),
      sweepAgeSeconds: delta(a.sightings.sweepAgeSeconds, b.sightings.sweepAgeSeconds),
    } : missing,
    withdrawals: isRecord(wa) && isRecord(wb) ? { total: delta(wa.total, wb.total),
      byAge: counters(ages + " small", wa.byAge, wb.byAge, wa.total, wb.total) } : missing,
    priceChanges: isRecord(pa) && isRecord(pb) ? {
      ...counters("decrease increase unchanged singleObservation unknown", pa, pb, left, right),
      relative: counters(relative, pa.relative, pb.relative,
        changes(pa), changes(pb)) } : missing,
    photos: { ...counters("alignedOffers unavailableOffers", a.photos, b.photos, left, right),
      ...counters("rawReferences admittedReferencesOnAlignedOffers admittedReferences", a.photos, b.photos) },
    anomalies: { ...counters("measuredOffers missingOffers unavailableOffers", a.anomalies, b.anomalies, left, right),
      total: delta(a.anomalies?.total, b.anomalies?.total) },
    refresh: counters("lagSeconds collectionAgeSeconds currentRows choicesRows", a.refresh, b.refresh),
    plan: plan(a.plan, b.plan),
  };
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 4) throw Error("invalid_invocation");
    const reports = await Promise.all(process.argv.slice(2).map(async path => JSON.parse(await readFile(path, "utf8"))));
    console.log(JSON.stringify(compareReports(...reports)));
  } catch (error) {
    const known = ["invalid_invocation", "incompatible_source", "incompatible_schema"];
    console.error(known.includes(error.message) ? error.message : "comparison_failed");
    process.exitCode = 1;
  }
}
