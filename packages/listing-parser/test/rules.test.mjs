import assert from "node:assert/strict";
import test from "node:test";

import {
  analyzeListing,
  parseCorrection,
  parseLocaleNumberHundredths,
  SYNTHETIC_LISTING_TAXONOMY as taxonomy,
  SYNTHETIC_MODEL_YEAR_RANGES as modelYearRanges,
  toCorrections,
  workspaceBoundary,
} from "@auto-world/listing-parser";

const reference = { year: 2026, month: 12 };
const options = { reference, taxonomy, modelYearRanges };
const analyze = (text, extra = {}) => {
  const result = analyzeListing(text, { ...options, ...extra });
  assert.equal(result.status, "analyzed");
  return result.analysis;
};
const ids = (items) => items.map((item) => item.id);

test("exposes the built package root", () => {
  assert.deepEqual(workspaceBoundary, { name: "@auto-world/listing-parser", kind: "package", status: "active" });
});

test("parses FR, DE, EN and CH number formats exactly", () => {
  assert.equal(parseLocaleNumberHundredths("12 500"), 1_250_000);
  assert.equal(parseLocaleNumberHundredths("12.500"), 1_250_000);
  assert.equal(parseLocaleNumberHundredths("12,500"), 1_250_000);
  assert.equal(parseLocaleNumberHundredths("12'500"), 1_250_000);
  assert.equal(parseLocaleNumberHundredths("12.500,50"), 1_250_050);
  assert.equal(parseLocaleNumberHundredths("12,500.5"), 1_250_050);
  assert.equal(parseLocaleNumberHundredths("12 500,5"), 1_250_050);
  assert.equal(parseLocaleNumberHundredths("12.500.50"), undefined);
  assert.equal(parseLocaleNumberHundredths("12.500,000"), undefined);
});

test("lists undeclared decision fields as not specified", () => {
  const analysis = analyze("Fictiva Ondine essence, 85 000 km\nVisible samedi.");
  assert.deepEqual(analysis.missing.map((item) => item.field), ["registration", "price", "gearbox", "power", "body", "country", "postalCode"]);
  assert.ok(ids(analysis.requests).includes("ask_price"));
  assert.ok(ids(analysis.checks).includes("price_absent"));
});

test("contradictions leave the field unknown and ask for confirmation", () => {
  const analysis = analyze("Fictiva Ondine. Kilométrage : 85 000 km. Le compteur affiche 58 000 km.");
  assert.equal(analysis.fields.mileage, undefined);
  assert.deepEqual(analysis.missing.find((item) => item.field === "mileage"), { field: "mileage", reason: "conflicting" });
  const check = analysis.checks.find((item) => item.id === "conflicting_values");
  assert.deepEqual(check.evidence.map((span) => span.excerpt), ["Kilométrage : 85 000 km", "Le compteur affiche 58 000 km"]);
  assert.ok(analysis.requests.some((request) => request.id === "confirm_value" && request.field === "mileage"));
});

test("annual mileage, future year and model years are checked deterministically", () => {
  assert.ok(ids(analyze("Exemplar Tessel, MEC 01/2024, Kilométrage : 148 000 km").checks).includes("mileage_per_year_high"));
  assert.ok(ids(analyze("Synthetica Lyre, Année : 2008, Kilométrage : 19 000 km").checks).includes("mileage_per_year_low"));
  const normal = analyze("Exemplar Tessel, MEC 01/2020, Kilométrage : 90 000 km");
  assert.ok(!ids(normal.checks).some((id) => id.startsWith("mileage_per_year")));
  assert.ok(ids(analyze("Fictiva Selva, mise en circulation : 05/2027").checks).includes("registration_in_future"));
  const outside = analyze("Je vends mon Imaginaut Quill, mise en circulation 2015");
  assert.deepEqual(outside.checks.find((check) => check.id === "registration_outside_model_range").params, { year: 2015, from: 2020, to: 2026 });
  assert.ok(!ids(analyze("Je vends mon Imaginaut Quill, mise en circulation 2015", { modelYearRanges: undefined }).checks).includes("registration_outside_model_range"));
});

test("kW and ch must describe the same engine", () => {
  const analysis = analyze("Moteur 96 kW (150 ch)");
  assert.equal(analysis.fields.power, undefined);
  assert.deepEqual(analysis.checks.find((check) => check.id === "power_units_mismatch").params, { kw: 96, declared: 150, expected: 131, hp: 0 });
  assert.equal(analyze("Moteur 110 kW (150 ch)").fields.power.value.kw, 110);
});

test("requests follow the declared vehicle", () => {
  const young = analyze("Exemplar Tessel électrique\nMise en circulation : 06/2024, Kilométrage : 30 000 km, prix 25 000 €");
  assert.ok(!ids(young.requests).includes("inspection_report"), "no inspection under four years");
  assert.ok(ids(young.requests).includes("battery_health_report"));
  const old = analyze("Fictiva Ondine diesel 2012\nKilométrage : 168 000 km. Prix : 4 000 €. Importée d'Allemagne.");
  for (const id of ["inspection_report", "timing_belt_proof", "import_documents", "administrative_status", "spare_key", "maintenance_invoices"]) {
    assert.ok(ids(old.requests).includes(id), id);
  }
  assert.deepEqual([...new Set(old.requests.map((request) => request.kind))], ["question", "document"]);
});

test("buyer corrections replace a value, keep the original excerpt and settle conflicts", () => {
  const text = "Fictiva Ondine. Kilométrage : 85 000 km. Le compteur affiche 58 000 km. Prix : 9 000 €";
  const corrections = toCorrections({ mileage: { text: "85 000" }, price: { text: "8 500", option: "EUR" } }, { taxonomy, reference });
  const analysis = analyze(text, { corrections });
  assert.equal(analysis.fields.mileage.origin, "corrected");
  assert.equal(analysis.fields.mileage.value.km, 85_000);
  assert.deepEqual(analysis.fields.mileage.evidence, [{ source: "user", excerpt: "85 000" }]);
  assert.equal(analysis.fields.price.value.amountMinor, 850_000);
  assert.deepEqual(analysis.fields.price.replaced.map((span) => span.excerpt), ["Prix : 9 000 €"]);
  assert.ok(!analysis.checks.some((check) => check.fields.includes("mileage") && check.id === "conflicting_values"));
});

test("stored corrections are parsed again and invalid ones are dropped", () => {
  const corrections = toCorrections({
    mileage: { text: "beaucoup" },
    price: { text: "12 000", option: "XYZ" },
    fuel: { text: "", option: "nuclear" },
    gearbox: { text: "", option: "manual" },
    make: { text: "", option: "make_imaginaut" },
    model: { text: "", option: "model_fictiva_ondine" },
    registration: { text: "13/2020" },
    __proto__: { text: "x" },
  }, { taxonomy, reference });
  assert.deepEqual(Object.keys(corrections).sort(), ["gearbox", "make"]);
  assert.equal(parseCorrection("model", { text: "", option: "model_imaginaut_orbis" }, { taxonomy, reference, makeId: "make_imaginaut" }).value.label, "Orbis");
  assert.equal(parseCorrection("registration", { text: "03/2018" }, { reference }).value.month, 3);
  assert.equal(parseCorrection("power", { text: "150", option: "ch" }, { reference }).value.kw, 110);
  assert.equal(parseCorrection("mileage", { text: "52 000 miles" }, { reference }).value.km, 83_686);
});


test("a single line is prose, a separate short title may declare its specifications", () => {
  const title = "Fictiva Ondine essence — 85 000 km — 9 250 €";
  const singleLine = analyze(title);
  assert.deepEqual(singleLine.fields, {});
  assert.equal(singleLine.suggestions.find((item) => item.field === "price")?.reason, "unlabeled_amount");
  assert.ok(!singleLine.checks.some((item) => item.fields.includes("price")));
  const multiline = analyze(`${title}\nCarnet complet.`);
  assert.equal(multiline.fields.price?.value.amountMinor, 925000);
  assert.equal(multiline.fields.mileage?.value.km, 85000);
  assert.equal(multiline.fields.make?.value.label, "Fictiva");
  for (const line of ["Franchise — 600 €", "Fictiva Ondine — 600 € Selbstbeteiligung", "Fictiva Ondine — 950 € de malus"]) {
    assert.equal(analyze(`${line}\nContactez-moi par téléphone.`).fields.price, undefined, line);
  }
});

test("first-person sale language attributes identity only, unless another vehicle appears", () => {
  for (const text of ["Je vends ma Fictiva Ondine, diesel.", "Verkaufe meinen Fictiva Ondine, Diesel.", "Selling my Fictiva Ondine, diesel."]) {
    const analysis = analyze(text);
    assert.equal(analysis.fields.make?.value.label, "Fictiva");
    assert.equal(analysis.fields.model?.value.label, "Ondine");
    assert.equal(analysis.fields.fuel, undefined);
    assert.equal(analysis.suggestions.find((item) => item.field === "fuel")?.value, "diesel");
  }
  assert.equal(analyze("Je vends ma Fictiva Ondine. Nous gardons notre Exemplar Pivot.").fields.model, undefined);
});

test("only attributed or buyer-confirmed values drive derived checks", () => {
  const text = "Mise en circulation : 01/2024. Elle a parcouru 148 000 km.";
  const base = analyze(text);
  const suggestion = base.suggestions.find((item) => item.field === "mileage");
  assert.ok(suggestion);
  assert.equal(base.fields.mileage, undefined);
  assert.ok(!ids(base.checks).includes("mileage_per_year_high"));
  const corrections = toCorrections({ mileage: { text: "", suggestionId: suggestion.id } }, { ...options, suggestions: base.suggestions });
  const result = analyze(text, { corrections });
  assert.equal(result.fields.mileage.origin, "confirmed");
  assert.deepEqual(result.fields.mileage.evidence, suggestion.evidence);
  assert.ok(ids(result.checks).includes("mileage_per_year_high"));
  assert.ok(!result.suggestions.some((item) => item.field === "mileage"));
  assert.equal(analyze("Mise en circulation : 01/2024.", { corrections }).fields.mileage, undefined);
});


test("sentence and block qualifications keep labeled candidates pending", () => {
  for (const [text, field, suffix, reason = "limited_scope"] of [
    ["Prix : 740 € pour les barres de toit seules. Le tarif du véhicule sera donné au téléphone.", "price", "pour les barres de toit seules.", "qualified_price"],
    ["Kilométrage : 900 km depuis le remplacement, kilométrage total inconnu.", "mileage", "kilométrage total inconnu."],
    ["Erstzulassung: 02/2018 laut Musterpapier des Nachbarstands.", "registration", "laut Musterpapier des Nachbarstands."],
    ["Country: France is the destination. Car location by appointment.", "country", "is the destination."],
    ["Fiche du véhicule de courtoisie\nKilométrage : 6 320 km\nCarburant : essence.", "fuel", "Carburant : essence."],
    ["Données selon la fiche du vendeur précédent\nPuissance : 90 kW\n\nCaractéristiques :\nPuissance : 100 kW", "power", "Puissance : 90 kW"],
    ["Fictiva Selva\nJe cède uniquement les jantes, sans véhicule.", "make", "Fictiva Selva"],
  ]) {
    const analysis = analyze(text);
    const item = analysis.suggestions.find((suggestion) => suggestion.field === field);
    assert.ok(item, text);
    assert.equal(item.reason, reason, text);
    assert.ok(item.evidence[0].sentence.excerpt.endsWith(suffix), text);
    if (text.includes("100 kW")) assert.equal(analysis.fields.power?.value.kw, 100);
    else assert.equal(analysis.fields[field], undefined, text);
  }
  for (const [text, fuel] of [
    ["Fuel: electric once converted; currently petrol.", "petrol"],
    ["Carburant : électrique après conversion, actuellement diesel.", "diesel"],
    ["Kraftstoff: Elektro nach Umbau; derzeit Benzinmotor.", "petrol"],
  ]) {
    const analysis = analyze(text);
    assert.equal(analysis.fields.fuel?.value, fuel, text);
    assert.equal(analysis.suggestions.find((item) => item.field === "fuel")?.reason, "limited_scope", text);
  }
  assert.equal(analyze("Loaner specifications:\nFuel: electric once converted; currently petrol.").fields.fuel, undefined);
  assert.equal(analyze("Fuel: electric once converted; currently petrol, on the loaner.").fields.fuel, undefined);
  assert.equal(analyze("Loaner fuel is electric once converted; currently petrol.").fields.fuel, undefined);
});

test("sentence evidence clips with exact offsets and retains the matched value", () => {
  const text = `Prix : 740 € pour les barres de toit seules, ${"avec fixation ".repeat(20)}. Prix : 12 000 €.`;
  const analysis = analyze(text);
  const [unconfirmed] = analysis.suggestions.filter((item) => item.field === "price");
  const window = unconfirmed.evidence[0].sentence;
  assert.ok(window.clippedEnd);
  assert.equal(window.excerpt.length, 160);
  assert.equal(text.slice(window.start, window.end), window.excerpt);
  assert.equal(text.slice(window.valueStart, window.valueEnd), "740 €");
  assert.equal(analysis.fields.price.value.amountMinor, 1_200_000);
  assert.equal(analysis.fields.price.evidence[0].sentence.excerpt, "Prix : 12 000 €.");
  const accented = analyze("Prix : 7 980 € avec les deux clés. Appelez le samedi.");
  assert.equal(accented.suggestions.find((item) => item.field === "price").evidence[0].sentence.excerpt, "Prix : 7 980 € avec les deux clés.");
});


test("the fifth review's false prices stay pending with their reason and original text", () => {
  for (const [text, reason, amount, heading] of [
    ["Vends ma citadine sans les accessoires.\nGalerie de toit vendue à part :\nPrix : 325 €\nPour la voiture, appelez-moi.", "restricted_block", 32500, "Galerie de toit vendue à part :"],
    ["Le véhicule n’est plus disponible, il reste le jeu de jantes.\nPrix : 680 € la paire.", "qualified_price", 68000],
    ["Verkauf gegen Gebot. Hier die Angaben vom Gutachter:\nWiederbeschaffungswert\nPreis: 18.670 €\nBitte realistisches Angebot senden.", "restricted_block", 1867000, "Verkauf gegen Gebot. Hier die Angaben vom Gutachter:"],
    ["Preis: 7.480 € zuzüglich zwingender Batterieablöse von 2.000 €. Nur komplett abzugeben.", "qualified_price", 748000],
    ["Price: £5,830 per half share. Two owners selling jointly, both shares required.", "qualified_price", 583000],
    ["Fiche assurance du véhicule\nValeur de remplacement\nPrix : 17 490 €\nJe prendrai la meilleure offre.", "contradictory_price_signal", 1749000],
  ]) {
    const analysis = analyze(text);
    assert.equal(analysis.fields.price, undefined, text);
    const item = analysis.suggestions.find((candidate) => candidate.field === "price" && candidate.value.amountMinor === amount);
    assert.ok(item, text);
    assert.equal(item.reason, reason, text);
    assert.equal(item.evidence[0].heading?.excerpt, heading, text);
    if (heading !== undefined) {
      const span = item.evidence[0].heading;
      assert.equal(text.slice(span.start, span.end), heading);
    }
  }
});

test("explicit price terms are accepted and unfamiliar suffixes and sale signals stay pending", () => {
  for (const price of ["Prix : 8 930 € TTC, négociable", "Preis: 8.930 € VB statt 9.200 €",
    "Price: £8,930 OBO (was £9,200).", "Prix : 8 930 € ~~9 200 €~~", "Price: £8,930 fixed."]) {
    assert.equal(analyze(price).fields.price?.value.amountMinor, 893000, price);
  }
  for (const suffix of ["each", "la paire", "per quarter", "– applies to the wheels", "incl. a mandatory membership", "+ 1 800 €", "mit zusätzlicher Ablöse"]) {
    const analysis = analyze(`Price: £8,930 ${suffix}`);
    assert.equal(analysis.fields.price, undefined, suffix);
    assert.equal(analysis.suggestions.find((item) => item.field === "price")?.reason, "qualified_price", suffix);
  }
  for (const signal of ["Prix sur demande", "Fahrzeugpreis auf Anfrage", "Vehicle no longer available.", "Offers invited.", "Pour la voiture, appelez-moi."]) {
    const analysis = analyze(`Prix : 8 930 €\n${signal}`);
    assert.equal(analysis.fields.price, undefined, signal);
    assert.equal(analysis.suggestions.find((item) => item.field === "price")?.reason, "contradictory_price_signal", signal);
  }
});

test("the block introducer applies to every field until the next heading or blank line", () => {
  const analysis = analyze("Galerie de toit vendue à part :\nWerte für das Zubehör\nPrix : 325 €\nPuissance : 90 kW\nCaractéristiques :\nKilométrage : 75 000 km\nPuissance : 100 kW");
  assert.equal(analysis.fields.mileage?.value.km, 75000);
  assert.equal(analysis.fields.power?.value.kw, 100);
  const suggestion = analysis.suggestions.find((item) => item.field === "power");
  assert.equal(suggestion.reason, "restricted_block");
  assert.equal(suggestion.evidence[0].heading.excerpt, "Galerie de toit vendue à part :");
  assert.equal(analyze("Fictiva Ondine :\nPrix : 8 930 €").fields.price?.value.amountMinor, 893000);
  assert.equal(analyze("Prix du porte-vélos :\nPrix : 325 €").fields.price, undefined);
  assert.equal(analyze("Prix du porte-vélos :\n\nPrix : 325 €").fields.price, undefined);
  assert.equal(analyze("Fictiva Selva — Galerie de toit vendue à part :\nPrix : 325 €").fields.price, undefined);
});

test("currency prefixes do not match inside words and a declared US country resolves a dollar sign", () => {
  const analysis = analyze("Notre Imaginaut Orbis essence roule encore tous les jours. Compteur 147 620 km. À débattre sur place.");
  assert.equal(analysis.fields.mileage?.value.km, 147620);
  assert.equal(analysis.fields.price, undefined);
  assert.ok(!analysis.suggestions.some((item) => item.field === "price"));
  for (const prefix of ["ailleursEUR", "exCHF", "auditGBP", "dontUSD", "trucKRW", "transfr."]) {
    assert.deepEqual(analyze(`Prix : ${prefix} 8 930`).suggestions.filter((item) => item.field === "price"), [], prefix);
  }
  assert.deepEqual(analyze("Price: $9,735\nLocation: United States").fields.price?.value, { amountMinor: 973500, currency: "USD" });
  assert.equal(analyze("Price: $9,735\nUS destination.").fields.price, undefined);
  assert.equal(analyze("Carrosserie : break").fields.body?.value, "wagon");
  assert.equal(analyze("Karosserie: Limousine").fields.body?.value, "sedan");
});

test("suggestions retain their vehicle specifications heading", () => {
  const analysis = analyze("Fictiva Ondine\nCaractéristiques :\n325 €");
  const price = analysis.suggestions.find((item) => item.field === "price");
  assert.equal(price?.evidence[0].heading?.excerpt, "Caractéristiques :");
  assert.equal(price.reason, "unlabeled_amount");
});

test("recognizes manual gearbox descriptions in the body and ignores documentation", () => {
  for (const body of ["Manual", "manual", "Manuelle", "Manuell", "Manual diesel estate, kept indoors."]) {
    const analysis = analyze("Fictiva Ondine\n" + body);
    assert.equal(analysis.suggestions.find((item) => item.field === "gearbox")?.value, "manual", body);
  }
  for (const body of ["Owner’s manual", "Handbuch", "Owner's manual diesel edition"]) {
    const analysis = analyze("Fictiva Ondine\n" + body);
    assert.equal(analysis.fields.gearbox, undefined);
    assert.ok(!analysis.suggestions.some((item) => item.field === "gearbox"));
  }
});

test("display headings stop at blank lines after unlabeled values and at new subjects", () => {
  const title = "Fictiva Ondine\nCaractéristiques :\n";
  const costs = analyze(title + "325 €\nManual diesel estate\n\nRemorque vendue 450 €.").suggestions.filter((item) => item.field === "price");
  assert.deepEqual(costs.map((item) => [item.value.amountMinor, item.evidence[0].heading?.excerpt]), [
    [32500, "Caractéristiques :"], [45000, undefined],
  ]);
  for (const gap of ["\n", "\n\n"]) {
    const analysis = analyze(title + "Kilométrage : 85 000 km" + gap + "Accessoires vendus à part\nPrix : 325 €");
    const price = analysis.suggestions.find((item) => item.field === "price");
    assert.equal(price.value.amountMinor, 32500);
    assert.equal(price.evidence[0].heading, undefined);
  }
});

test("manual gearbox is recognized in technical clauses", () => {
  for (const phrase of ["Manual estate, kept indoors.", "6-speed manual, kept indoors.", "5 speed manual",
    "Diesel, manual, estate.", "85 000 km, Manual, Diesel"]) {
    const analysis = analyze("Fictiva Ondine\n" + phrase);
    assert.equal(analysis.suggestions.find((item) => item.field === "gearbox")?.value, "manual", phrase);
  }
});

test("manual equipment and books never identify a manual gearbox", () => {
  for (const phrase of ["manual window", "manual windows", "manual mirrors", "manual seat", "manual sunroof",
    "manual steering", "manual choke", "manual heater", "manual electric windows", "manual diesel heater",
    "workshop manual diesel", "repair manual petrol models", "instruction manual hybrid system", "service manual",
    "operator's manual", "operators manual", "driver's manual", "drivers manual", "owner's manual", "owners manual",
    "manual de usuario", "manual del usuario"]) {
    const analysis = analyze("Fictiva Ondine " + phrase + "\nPrix : 8 000 €");
    assert.equal(analysis.fields.gearbox, undefined, phrase);
    assert.ok(!analysis.suggestions.some((item) => item.field === "gearbox"), phrase);
  }
  const analysis = analyze("Automatic transmission with manual windows");
  assert.equal(analysis.fields.gearbox?.value, "automatic");
  assert.ok(!analysis.suggestions.some((item) => item.field === "gearbox"));
});

test("manual title attributes remain declared before years, door counts and service notes", () => {
  for (const [title, fuel, body] of [
    ["1.6 manual diesel 2019", "diesel"], ["manual diesel 5dr", "diesel"],
    ["1.5 manual petrol 5 door", "petrol"], ["manual estate 2015", undefined, "wagon"],
    ["manual diesel estate 2015", "diesel", "wagon"], ["2.0 TDI manual diesel FSH", "diesel"],
  ]) {
    const { fields } = analyze(`Fictiva Ondine ${title}\nPrice: €8,000`);
    assert.deepEqual([fields.gearbox?.value, fields.fuel?.value, fields.body?.value], ["manual", fuel, body], title);
  }
});

test("manual descriptions in prose keep each suggested vehicle attribute", () => {
  for (const [phrase, body] of [
    ["Manual diesel hatchback with sunroof.", "hatchback"], ["Lovely manual diesel estate, one owner.", "wagon"],
    ["The car is a manual diesel."], ["1.6 manual diesel"], ["2019 manual diesel estate", "wagon"],
    ["Manual diesel with full service history"],
  ]) {
    const { suggestions } = analyze(`Fictiva Ondine\n${phrase}`);
    const value = (field) => suggestions.find((item) => item.field === field)?.value;
    assert.deepEqual([value("gearbox"), value("fuel"), value("body")], ["manual", "diesel", body], phrase);
  }
});

test("equipment lists and manual noun phrases yield no vehicle suggestions", () => {
  for (const phrase of [
    "Bon état général, mécanique, carrosserie et intérieur.", "Révisions faites : freins, mécanique, pneus.",
    "Très bon état - mécanique - carrosserie", "Climatisation, manuelle", "Manual, workshop, service history",
    "Owner's manual, manual, spare key", "Sièges en cuir, électrique, chauffants", "Seats: leather, electric, heated",
    "Windows - electric, mirrors - manual", "Climatisation, automatique, bizone",
    "Climate control: dual zone, automatic, with rear vents", "Phares, auto, essuie-glaces, auto",
    "Leather, coupe, sport", "coupé, cabriolet ou break : nous consulter",
    "manual diesel pump", "manual petrol cap release", "manual estate tailgate", "manual hybrid mode button",
    "manual electric parking brake", "The manual diesel models are rare", "Not a manual diesel", "no 6-speed manual",
  ]) {
    const price = /^(Seats|Windows)/u.test(phrase) ? "Price: 8,000 EUR" : "Prix : 8 000 €";
    const analysis = analyze(`Fictiva Ondine\n${price}\n${phrase}`);
    assert.deepEqual(analysis.suggestions, [], phrase);
    for (const field of ["gearbox", "fuel", "body"]) assert.equal(analysis.fields[field], undefined, phrase);
  }
});

test("explicit manual descriptors keep the gearbox", () => {
  assert.equal(analyze("Fictiva Ondine no 6-speed manual\nPrice: 8,000 EUR").fields.gearbox, undefined);
  for (const phrase of ["Diesel - manuelle", "hybride, manuelle", "Manual diesel estate", "manual diesel.", "Manual gearbox", "Manual transmission"]) {
    const analysis = analyze("Fictiva Ondine\n" + phrase);
    assert.equal(analysis.fields.gearbox?.value ?? analysis.suggestions.find((s) => s.field === "gearbox")?.value, "manual", phrase);
  }
});

test("a separately sold object ends the displayed vehicle heading", () => {
  const analysis = analyze("Fictiva Ondine\nCaractéristiques :\n325 €\nDiesel\nRemorque vendue 450 €");
  assert.deepEqual(analysis.suggestions.filter((s) => s.field === "price").map((s) =>
    [s.value.amountMinor, s.evidence[0].heading?.excerpt]), [[32500, "Caractéristiques :"], [45000, undefined]]);
});

test("repeated dollar prices followed by a cash alternative use distinct evidence", () => {
  const analysis = analyze("Price: $12,500\nAsking price: $12,500\nOr $11,900 cash");
  const check = analysis.checks.find((item) => item.id === "price_currency_ambiguous");
  assert.equal(check?.params.count, 2);
  assert.deepEqual(check.evidence.map((span) => span.sentence.excerpt), ["Price: $12,500", "Or $11,900 cash"]);
});
