import { sortLabels } from "../../catalogue/filters";
import { countryName } from "../../catalogue/countries";
import { queryFields, pageWindow, type PageWindow } from "../../catalogue/window";
import { formatKm } from "./format";

const integer = new Intl.NumberFormat("fr-FR");

export function activeCriteria(window: PageWindow) {
  const criteria = ([
    ["brand", window.brand],
    ["model", window.model],
    ["fuel", window.fuel],
    ["gearbox", window.gearbox && "Boîte " + window.gearbox.toLocaleLowerCase("fr")],
    ["body", window.body],
    ["color", window.color && "Couleur · " + window.color],
    ["upholstery", window.upholstery && "Sellerie · " + window.upholstery],
    ["doors", window.doors && window.doors + (window.doors === 1 ? " porte" : " portes")],
    ["seatsMin", window.seatsMin && "Places min. · " + window.seatsMin],
    ["seatsMax", window.seatsMax && "Places max. · " + window.seatsMax],
    ["firstOwner", window.firstOwner && "Première main"],
    ["inspectionValid", window.inspectionValid && "Contrôle technique valide"],
    ["serviceBook", window.serviceBook && "Carnet d’entretien"],
    ["hasPhotos", window.hasPhotos && "Avec photos"],
    ["hasPrice", window.hasPrice && "Prix de vente renseigné"],
    ["priceMin", window.priceMin !== undefined && "Dès " + integer.format(window.priceMin) + " €"],
    ["priceMax", window.priceMax !== undefined && "Jusqu’à " + integer.format(window.priceMax) + " €"],
    ["yearMin", window.yearMin !== undefined && "À partir de " + window.yearMin],
    ["yearMax", window.yearMax !== undefined && "Jusqu’en " + window.yearMax],
    ["kmMin", window.kmMin !== undefined && formatKm(window.kmMin) + " min."],
    ["kmMax", window.kmMax !== undefined && formatKm(window.kmMax) + " max."],
  ] as const).flatMap(([key, label]) => label ? [{ key, label, value: window[key] }] : []);
  return [...criteria, ...(window.pays ?? []).map(code => ({ key: "pays" as const, label: countryName(code), value: code }))];
}

const fieldNames: Partial<Record<keyof PageWindow, string>> = {
  brand: "Marque", model: "Modèle", fuel: "Énergie", body: "Carrosserie",
};

export function savedCriteriaLabel(criteria: string) {
  if (criteria === "source=leparking") return "Toutes les annonces Le Parking";
  const window = pageWindow(queryFields(new URLSearchParams(criteria)));
  if (!window) return "";
  const filters = activeCriteria(window).map(({ key, label }) =>
    fieldNames[key] ? fieldNames[key] + " · " + label : label);
  if (window.q) filters.unshift("« " + window.q + " »");
  if (window.sort) filters.push(sortLabels[window.sort]);
  return filters.join(" · ");
}
