import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compareReports } from "../scripts/useful-inventory-compare.mjs";

const fields = (denominator, valid) => ({ price: { denominator, valid, populated: valid, missing: denominator-valid } });
const group = (offers, valid) => ({ offers, fields: fields(offers, valid) });
function report(n = 20) {
  return {
    source: "src_leparking_fr", schemaVersion: 1, asOf: "2026-12-07T10:00:00.123456Z", registryRevision: 3,
    counts: { inputRecords: n+5, excludedRecords: 5, excluded: { ineligible_link: 5 }, qualifiedSourceOffers: n },
    fields: fields(n,10), freshness: { lastSeen: { within1Day: 10, within7Days: n-10 } },
    intents: [
      { id:"electric", denominator:n, candidateOffers:5, rejected:{ over_budget:n-5 } },
      { id:"any-market-budget", denominator:n, candidateOffers:n, rejected:{} },
    ],
    segments: { "FR/brand1": group(n,10) }, sellerSites: { site1: group(n,10) },
    plan: { segments: { total:n, capped:10, byStatus:[{status:"pending",segments:n,capped:10}] } },
    sightings: { seenInLatestSweep:10, retainedNotSeenInLatestSweep:n-10, unknown:0 },
    withdrawals: { total:n, byAge:{within1Day:10,small:n-10} },
    priceChanges: { decrease:10, increase:n-10, unchanged:0, unknown:0, relative:{under5:10,atLeast20:n-10} },
  };
}

test("écarts signés et points sur les dénominateurs respectifs, intentions par identifiant", () => {
  const b = report(40);
  b.intents.reverse();
  const r = compareReports(report(), b);
  assert.deepEqual(r.counts.qualifiedSourceOffers, { value:20, points:8.88888889 });
  assert.deepEqual(r.counts.excluded.ineligible_link, { value:0, points:-8.88888889 });
  assert.deepEqual(r.fields.price.valid, { value:0, points:-25 });
  assert.deepEqual(r.freshness.lastSeen.within7Days, { value:20, points:25 });
  assert.deepEqual(r.intents.electric.candidateOffers, { value:0, points:-12.5 });
  assert.deepEqual(r.intents.electric.rejected.over_budget, { value:20, points:12.5 });
  assert.deepEqual(r.plan.segments.byStatus.pending.capped, { value:0, points:-25 });
  assert.deepEqual(r.sightings.seenInLatestSweep, { value:0, points:-25 });
  assert.deepEqual(r.withdrawals.byAge.within1Day, { value:0, points:-25 });
  assert.deepEqual(r.priceChanges.relative.under5, { value:0, points:-25 });
  assert.equal(compareReports(b, report()).fields.price.missing.value, -20);
});

test("deux rapports v1 creux comparent les zéros publiés et conservent leurs références", () => {
  const a = report(), b = report();
  b.asOf = "2026-12-16T11:00:00Z";
  b.registryRevision = 4;
  b.counts.excluded = { withdrawn:5 };
  b.freshness.lastSeen = { within7Days:20 };
  b.intents[0].rejected = { price_unverifiable:15 };
  b.withdrawals.byAge = { within7Days:20 };
  b.priceChanges.relative = { from5To10:20 };
  b.plan.segments.byStatus = [{ status:"complete", segments:20, capped:10 }];
  a.sightings.sweepAgeSeconds = 120;
  b.sightings.sweepAgeSeconds = 80;
  const r = compareReports(a,b);
  assert.deepEqual(r.before, { asOf:a.asOf, registryRevision:3 });
  assert.deepEqual(r.after, { asOf:b.asOf, registryRevision:4 });
  assert.deepEqual(r.counts.excluded.withdrawn, { value:5, points:20 });
  assert.deepEqual(r.freshness.lastSeen.within1Day, { value:-10, points:-50 });
  assert.deepEqual(r.intents.electric.rejected.over_budget, { value:-15, points:-75 });
  assert.deepEqual(r.withdrawals.byAge.within7Days, { value:20, points:100 });
  assert.deepEqual(r.priceChanges.relative.under5, { value:-10, points:-50 });
  assert.deepEqual(r.plan.segments.byStatus.complete.capped, { value:10, points:50 });
  assert.deepEqual(r.sightings.sweepAgeSeconds, { value:-40, points:"not_comparable" });
  assert.equal(a.counts.excluded.withdrawn, undefined);
});

test("rapport historique non versionné, champs ajoutés et données indisponibles", () => {
  const a = report(), b = report();
  delete a.schemaVersion;
  delete a.priceChanges;
  a.withdrawals = "unavailable";
  a.sightings = { seenInLatestRun:20, unknown:0 };
  delete a.fields.price.valid;
  delete a.freshness.lastSeen.within1Day;
  delete a.counts.excluded.ineligible_link;
  a.intents.pop();
  b.fields.co2 = { denominator:20, valid:0 };
  const r = compareReports(a,b);
  for (const value of [r.priceChanges,r.withdrawals,r.sightings,r.fields.co2,r.fields.price.valid,
    r.freshness.lastSeen.within1Day,r.counts.excluded.ineligible_link,r.intents["any-market-budget"]]) {
    assert.equal(value,"not_comparable");
  }
  assert.equal(r.fields.price.missing.value, 0);
});

test("zéro mesuré, dénominateur nul et montant absent", () => {
  const a = report();
  a.fields = fields(0,0);
  a.fields.price.missing = null;
  const r = compareReports(a,report());
  assert.deepEqual(r.fields.price.valid, { value:10, points:"not_comparable" });
  assert.equal(r.fields.price.missing,"not_comparable");
});

test("alias locaux permutés, couverture pondérée par pays et petits groupes séparés", () => {
  const a = report(), b = report();
  a.segments = { "FR/brand1":group(5,1), "FR/brand2":group(15,9) };
  b.segments = { "FR/brand2":group(10,8), "FR/brand5":group(5,4), "DE/brand1":group(5,1) };
  a.sellerSites = { site1:group(18,9), small:group(2,1) };
  b.sellerSites = { site9:group(17,9), small:group(3,1) };
  const r = compareReports(a,b);
  assert.deepEqual(r.segments["FR/published"].fields.price.valid,{ value:2, points:30 });
  assert.deepEqual(r.segments["FR/published"].offers,{ value:-5, points:-25 });
  assert.equal(r.segments["DE/published"], "not_comparable");
  assert.deepEqual(r.sellerSites.small.offers,{value:1,points:5});
  assert.equal(r.sellerSites.published.offers.value,-1);
  assert.doesNotMatch(JSON.stringify(r), /brand[0-9]|site[0-9]/u);
});

test("refuse sources, versions et structures incompatibles ou ambiguës", () => {
  for (const patch of [{asOf:"private"},{registryRevision:{private:1}},{source:"other"},{schema:"other"},{schemaVersion:2},{schemaVersion:null},{counts:{}},{segments:[]},
    {intents:[report().intents[0],report().intents[0]]},{segments:{"FR/brand1":group(4,1)}}]) {
    assert.throws(() => compareReports(report(), {...report(),...patch}), /incompatible_/u);
  }
});

test("CLI locale, sortie limitée aux agrégats même sur JSON invalide ou hostile", t => {
  const dir = mkdtempSync(join(tmpdir(),"inventory-compare-"));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const a = join(dir,"private-a"), b = join(dir,"private-b");
  const cli = (...args) => spawnSync(process.execPath, ["scripts/useful-inventory-compare.mjs",...args],{encoding:"utf8"});
  const input = report();
  input.counts.title = 19999;
  input.fields.private = {valid:19999};
  input.url = "https://example.invalid";
  writeFileSync(a,JSON.stringify(input));
  writeFileSync(b,JSON.stringify(report(40)));
  const ok = cli(a,b);
  assert.equal(ok.status,0,ok.stderr);
  assert.equal(JSON.parse(ok.stdout).counts.qualifiedSourceOffers.value,20);
  assert.doesNotMatch(ok.stdout,/title|private|19999|https:/u);
  for (const bad of ["private",JSON.stringify({...input,sellerSites:{"private":group(20,1)}}),
    JSON.stringify({...input,source:"private"})]) {
    writeFileSync(b,bad);
    const failed = cli(a,b);
    assert.equal(failed.status,1);
    assert.equal(failed.stdout,"");
    assert.doesNotMatch(failed.stderr,/private|19999|https:/u);
  }
  assert.equal(cli(a).status,1);
});
