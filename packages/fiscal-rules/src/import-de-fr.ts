import { isCivilDate } from "./dates.js";
import { estimateRegistration, type Fact, type Post } from "./index.js";
import { importPublication, amount, date, evidence, integer, outside, read, unknown, type ImportFact, type ImportFacts, type ImportPost } from "./import-facts.js";
import { formalities } from "./import-formalities.js";
import { importMalus } from "./import-malus.js";

function certificate<T>(value: T): Fact<T> {
  return { value, confidence: "supported", provenance: "certificate" };
}
function translate<T>(fact?: ImportFact<T>) {
  const value = read(fact);
  return value === undefined ? undefined : certificate(value);
}
function sharedTitles(f: ImportFacts, asOf: string) {
  const title = read(f.title), issue = date(f.titleDate);
  const known = read(f.history) === "first-permanent" && title && issue;
  const energy = read(f.energy);
  function domestic(on: string, cpi: boolean) {
    return estimateRegistration({
      corridor: certificate("ordinary"),
      event: certificate({ title: cpi ? "taxable-cpi" : "definitive", procedure: "ordinary-transfer", date: on,
        timing: read(f.titleTiming) === "planned" || on > asOf ? "planned" : "actual", basis: "delivery" }),
      homeRegion: translate(f.homeRegion), cpiApplicationRegion: translate(f.cpiRegion),
      energy: energy && certificate(energy === "E85" ? "fuel-hybrid" : energy),
      powerCv: read(f.vinMatches) === true ? translate(f.powerCv) : undefined,
      firstRegistration: translate(f.firstRegistration), shipmentDate: translate(f.shipment),
    }, asOf).posts;
  }
  function adapt(post: Post, on: string) {
    const result = post.status === "calculated" ? amount(post.cents, post.formula)
      : unknown(post.reason === "stale-source" ? 7 : 4, post.reason);
    return evidence({ ...result, registrationRules: post.rules }, on, "title");
  }
  const missing = unknown(4, "Qualifier la séquence de titres et la délivrance.");
  const permanent = known ? domestic(issue, title === "ordinary-cpi-identical-final") : undefined;
  const ww = read(f.ww), wwDate = date(f.wwDate);
  const wwUnknown = ww === "absent" ? outside("Aucun WW.") : unknown(4, "Y1/Y5 du WW non établis (D3), ou séquence inconnue.");
  const wwFixed = ww === "issued-taxable" && wwDate && (!issue || wwDate <= issue)
    ? evidence(adapt(domestic(wwDate, true).Y4, wwDate), wwDate, "ww") : ww === "absent" ? wwUnknown : missing;
  return { Y1: permanent ? adapt(permanent.Y1, issue!) : missing, Y2: outside("VP M1 hors champ de Y2."),
    Y4: permanent ? adapt(permanent.Y4, issue!) : missing,
    Y5: permanent && !(f.shipment && !date(f.shipment)) ? adapt(permanent.Y5, date(f.shipment) ?? issue!) : missing,
    wwY1: wwUnknown, wwY4: wwFixed, wwY5: wwUnknown };
}

/** Estime les débours selon les preuves disponibles. La date civile evaluatedOn
 * sert à vérifier la fraîcheur des sources. totalAdditionalCents est absent
 * dès qu’un poste du sous-total est non calculé ou estimé.
 */
export function estimateImportDeFr(facts: ImportFacts, evaluatedOn: string) {
  if (!isCivilDate(evaluatedOn)) throw new RangeError("Date civile d’évaluation invalide");
  const scope = read(facts.corridor), history = read(facts.history);
  const reimport = scope === "de-fr-private-m1" && history === "previous-french";
  const malus = importMalus(facts);
  const candidates = { ...formalities(facts), ...sharedTitles(facts, evaluatedOn), co2: malus.co2, mass: malus.mass };
  type Key = keyof typeof candidates;
  const included: Key[] = [], excluded: Key[] = [], unknownPosts: Key[] = [], estimated: Key[] = [];
  let subtotalCents = 0;
  function qualify(post: ImportPost, isMalus: boolean): ImportPost {
    if (reimport) return outside("Réimportation après un titre français, hors corridor d’achat.");
    if (scope === "excluded") return outside("Opération exclue du corridor Allemagne–France.");
    if (!scope) return unknown(5, "Confirmer le corridor de l’opération.");
    if (scope === "later-title-witness" && history !== "previous-french") return unknown(8, "Établir le titre français antérieur.");
    if (!isMalus && history === "previous-french") return outside("Titre français ultérieur, hors corridor d’achat.");
    if (evaluatedOn > "2027-12-07" && post.status === "calculated" && (post.rules.some(r => r.on >= evaluatedOn) || (isMalus && read(facts.titleTiming) === "planned"))) {
      return { ...unknown(7, "Source à revérifier après douze mois."), rules: post.rules };
    }
    return post;
  }
  const posts = { ...candidates };
  for (const key of Object.keys(posts) as Key[]) {
    const post = qualify(posts[key], key === "co2" || key === "mass");
    posts[key] = post;
    if (post.status === "calculated") { included.push(key); subtotalCents += post.cents; }
    else {
      excluded.push(key);
      if (post.status === "not-calculated") unknownPosts.push(key);
      if (post.status === "estimate") estimated.push(key);
    }
  }
  if (!Number.isSafeInteger(subtotalCents)) throw new RangeError("Sous-total hors plage entière sûre");
  const exact = scope === "de-fr-private-m1" && history === "first-permanent" && !unknownPosts.length && !estimated.length;
  const paid = integer(facts.pricePaidEuroCents);
  const landed = exact && paid !== undefined ? paid + subtotalCents : undefined;
  const y3Cents = posts.co2.status === "calculated" && posts.mass.status === "calculated"
    ? posts.co2.cents + posts.mass.cents : undefined;
  return { publication: importPublication, evaluatedOn, facts, posts, included, excluded, unknownPosts, estimated, y3Cents,
    ...(landed !== undefined && Number.isSafeInteger(landed) ? { totalLandedCents: landed } : {}),
    ...(reimport ? {} : { subtotalCents }), ...(exact ? { totalAdditionalCents: subtotalCents } : {}),
    familyRefund: qualify(malus.refund, true), pricePaidEuroCents: facts.pricePaidEuroCents,
    discount: !reimport && scope && scope !== "excluded" && "discount" in malus ? malus.discount : undefined };
}

export type ImportEstimate = ReturnType<typeof estimateImportDeFr>;
export type ImportPostKey = keyof ImportEstimate["posts"];
