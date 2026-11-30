// Synthetic browser rows only; no source access or production admission.
export const mediaRoot = "https://img.leboncoin.fr/api/v1/lbcpb1/images/";
export const photo = mediaRoot + "gh/bb/cc/gh" + "a".repeat(38) + ".jpg?rule=large";
export const secondPhoto = mediaRoot + "aa/bb/cc/78c4f2de-4ec6-45a2-8081-ab2e106ad504";
export const peugeotPhoto = mediaRoot + "aa/bb/cc/" + "d".repeat(40) + ".jpg";
export const modelsByBrand = { "Citroën": ["C3", "C4"], Peugeot: ["208", "308"], Renault: ["Clio"] };
export const filterOptions = {
  fuel: ["Diesel", "Essence"], gearbox: ["Automatique", "Manuelle"], body: ["Berline"],
  color: ["Gris", "Noir"], upholstery: ["Tissu"],
};
export const vehicleFacts = {
  "100": {fuel:"Diesel", gearbox:"Manuelle", body:"Berline", color:"Gris", upholstery:"Tissu",
    seats:5, doors:3, firstOwner:null, inspectionValid:true, serviceBook:null},
  "300": {fuel:"Diesel", gearbox:"Automatique", body:"Berline", color:"Noir", upholstery:"Tissu",
    seats:5, doors:5, firstOwner:true, inspectionValid:true, serviceBook:true},
};
export function makeCatalogueRows() { return [
  ["100", "Peugeot", "208", 1950000, 38700],
  ["200", "Renault", "Clio", null, null],
  ["300", "Citroën", "C3", 1399900, 50200],
].map(([id, brand, model, price, km]) => ({
  source_listing_id: id, source_url: "https://www.leboncoin.fr/ad/voitures/" + id, source_label: "Leboncoin",
  brand, model, year: 2022, price_amount_minor: price, price_currency: price === null ? null : "EUR",
  observed_at_kind: id === "200" ? "file_export" : "source_capture",
  mileage_km: km, observed_at: "2026-11-22T12:00:00+00:00", images: id === "300" ? [photo, secondPhoto] : id === "100" ? [peugeotPhoto] : [],
  ...vehicleFacts[id],
})); }

