"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, ChevronLeftIcon, Field, FilterIcon } from "@auto-world/design-system";
import type { PageWindow } from "../../catalogue/reader";
import { countryName, type CountryCount } from "../../catalogue/countries";
import { sortLabels, numericFilterLimits, type FilterOptions, type OptionKey, type FlagKey } from "../../catalogue/filters";

function RangeFields({ label, unit, lowerName, upperName, lower, upper, min, max, lowerLabel, upperLabel }: {
  label: string; unit: string; lowerName: string; upperName: string;
  lower?: number; upper?: number; min: number; max: number; lowerLabel?: string; upperLabel?: string;
}) {
  const [from, setFrom] = useState(lower?.toString() ?? "");
  const [to, setTo] = useState(upper?.toString() ?? "");
  return <fieldset className="catalogue-range">
    <legend>{label}</legend>
    <div className="catalogue-range-inputs">
      <Field id={lowerName} name={lowerName} label="Minimum" type="number" inputMode="numeric"
        aria-label={lowerLabel ?? label + " minimum"} placeholder={unit} min={min} max={to ? Math.min(max, Number(to)) : max}
        value={from} onChange={event => setFrom(event.currentTarget.value)} />
      <Field id={upperName} name={upperName} label="Maximum" type="number" inputMode="numeric"
        aria-label={upperLabel ?? label + " maximum"} placeholder={unit} min={from ? Math.max(min, Number(from)) : min} max={max}
        value={to} onChange={event => setTo(event.currentTarget.value)} />
    </div>
  </fieldset>;
}

function matchingLabel(options: readonly string[], value = "", source?: PageWindow["source"]) {
  if (source) {
    const fold = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("‐", "-").toLowerCase();
    const key = fold(value);
    return options.find(option => fold(option) === key) ?? "";
  }
  return options.find(option => option.toLowerCase() === value.toLowerCase()) ?? value;
}

function ChoiceField({ name, label, emptyLabel, options, selected, source }: {
  name: OptionKey; label: string; emptyLabel: string; options: readonly string[]; selected?: string; source?: PageWindow["source"];
}) {
  const current = matchingLabel(options, selected, source);
  return <div className="catalogue-select-label">
    <label htmlFor={"catalogue-" + name}>{label}</label>
    <select id={"catalogue-" + name} className="site-select" name={name} defaultValue={current}>
      <option value="">{emptyLabel}</option>
      {current && !options.includes(current) && <option>{current}</option>}
      {options.map(value => <option key={value}>{value}</option>)}
    </select>
  </div>;
}

function CheckFilter({ name, label, selected }: {
  name: FlagKey; label: string; selected?: 1;
}) {
  return <label className="catalogue-check-filter">
    <input type="checkbox" name={name} value="1" defaultChecked={selected === 1} />
    {label}
  </label>;
}

const countryCollator = new Intl.Collator("fr");

function CountryFilters({ countries, selected = [] }: {
  countries: readonly CountryCount[]; selected?: readonly string[];
}) {
  const ranked = [...countries].sort((a, b) => b.total - a.total || a.country.localeCompare(b.country));
  const visible = ranked.slice(0, 8);
  const more = ranked.slice(8).filter(entry => !selected.includes(entry.country))
    .sort((a, b) => countryCollator.compare(countryName(a.country), countryName(b.country)));
  for (const country of selected) {
    if (!visible.some(entry => entry.country === country)) {
      visible.push(ranked.find(entry => entry.country === country) ?? { country, total: 0 });
    }
  }
  function checkbox({ country, total }: CountryCount) {
    return <label key={country} className="catalogue-check-filter">
      <input type="checkbox" name="pays" value={country} defaultChecked={selected.includes(country)} />
      {countryName(country)} ({total.toLocaleString("fr-FR")})
    </label>;
  }
  return <fieldset className="catalogue-filter-section catalogue-country">
    <legend>Pays</legend>
    <div className="catalogue-filter-options">
      {visible.map(checkbox)}
      {!visible.length && <span>Aucun pays renseigné</span>}
    </div>
    {more.length > 0 && <details className="catalogue-refinements">
      <summary>Autres pays ({more.length}) <ChevronLeftIcon className="catalogue-filter-chevron" /></summary>
      <div className="catalogue-filter-options">{more.map(checkbox)}</div>
    </details>}
  </fieldset>;
}

const brandFormId = "catalogue-choix-marque";

function NativeBrandForm({ criteria }: { criteria: PageWindow }) {
  return <form id={brandFormId} hidden action="/catalogue" method="get" aria-label="Choisir la marque">
    {criteria.pays?.map(code => <input key={code} type="hidden" name="pays" value={code} />)}
    {Object.entries(criteria).map(([key, value]) => value !== undefined &&
      key !== "pays" && !["brand", "model", "after", "trail"].includes(key) && !(key === "limit" && value === 20) &&
      <input key={key} type="hidden" name={key} value={value} />)}
  </form>;
}

export function FilterPanel({ criteria, brands, modelsByBrand, filterOptions, countries, active }: {
  criteria: PageWindow; brands: readonly string[]; modelsByBrand: Readonly<Record<string, readonly string[]>>;
  countries: readonly CountryCount[]; filterOptions: FilterOptions; active: number;
}) {
  const appliedBrand = matchingLabel(brands, criteria.brand, criteria.source);
  const [brand, setBrand] = useState(appliedBrand);
  const initialModels = Object.hasOwn(modelsByBrand, brand) ? modelsByBrand[brand] : undefined;
  const [loaded, setLoaded] = useState<{ brand: string; models: string[] }>();
  const [failedBrand, setFailedBrand] = useState("");
  const [attempt, setAttempt] = useState(0);
  const needsModels = Boolean(criteria.source && brand && !initialModels && loaded?.brand !== brand);
  const modelError = needsModels && failedBrand === brand;
  const modelBusy = needsModels && !modelError;
  const models = initialModels ?? (loaded?.brand === brand ? loaded.models : []);
  const [model, setModel] = useState(() => matchingLabel(models, criteria.model, criteria.source));
  const form = useRef<HTMLFormElement>(null);
  const [revision, setRevision] = useState(0);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!needsModels) return;
    const controller = new AbortController();
    const offline = () => {
      controller.abort();
      setFailedBrand(brand);
    };
    async function loadModels() {
      if (!navigator.onLine) throw new Error();
      const response = await fetch("/catalogue/apercu?" + new URLSearchParams({ facet: "models", brand }), {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!controller.signal.aborted) setLoaded({ brand, models: data.models });
    }
    window.addEventListener("offline", offline);
    loadModels().catch(() => { if (!controller.signal.aborted) setFailedBrand(brand); });
    return () => {
      controller.abort();
      window.removeEventListener("offline", offline);
    };
  }, [brand, needsModels, attempt]);

  useEffect(() => {
    if (!criteria.source || !form.current || (!revision && brand === appliedBrand)) return;
    const unavailable = "Nombre indisponible — les filtres restent applicables";
    const controller = new AbortController();
    const offline = () => { controller.abort(); setPreview(unavailable); };
    const retry = () => setRevision(value => value + 1);
    window.addEventListener("offline", offline);
    window.addEventListener("online", retry);
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(form.current)) {
      if (typeof value === "string" && value && !["source", "html", "limit", "sort"].includes(key)) query.append(key, value);
    }
    const numericInputs = form.current.querySelectorAll<HTMLInputElement>('input[type="number"]');
    const valid = Array.from(numericInputs).every(input => input.validity.valid);
    for (const input of numericInputs) {
      if (input.value) query.set(input.name, String(input.valueAsNumber));
    }
    setPreview(!valid ? "" : navigator.onLine ? "Calcul en cours…" : unavailable);
    const timer = window.setTimeout(async () => {
      if (!valid || !navigator.onLine || controller.signal.aborted) return;
      try {
        const response = await fetch("/catalogue/apercu?" + query, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const { count, capped } = await response.json();
        if (!controller.signal.aborted) setPreview(count === 0 ? "0 annonce correspondante" :
          new Intl.NumberFormat("fr-FR").format(count) + (capped ? "+" : "") + (count === 1 ? " annonce" : " annonces"));
      } catch {
        if (!controller.signal.aborted) setPreview(unavailable);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", retry);
    };
  }, [revision, brand, model, criteria.source, appliedBrand]);
  const readNativeChoice = useCallback((select: HTMLSelectElement | null) => {
    // The member may already have changed the native select while scripts were loading.
    if (select && select.value !== appliedBrand) {
      setBrand(select.value);
      setModel("");
    }
  }, [appliedBrand]);

  const filters = <form ref={form} onChange={() => setRevision(value => value + 1)} action="/catalogue" method="get" aria-label="Filtrer les annonces" className="catalogue-filter-form"
    onInvalidCapture={event => {
      if (!(event.target instanceof Element)) return;
      let group = event.target.closest("details");
      while (group && event.currentTarget.contains(group)) {
        group.open = true;
        group = group.parentElement?.closest("details") ?? null;
      }
    }}
    onSubmit={event => {
      for (const input of event.currentTarget.querySelectorAll<HTMLInputElement>('input[type="number"]')) {
        if (input.value) input.value = String(input.valueAsNumber);
      }
    }}>
    {criteria.source && <input type="hidden" name="source" value={criteria.source} />}
    {criteria.html && <input type="hidden" name="html" value="1" />}
    {criteria.sort && <input type="hidden" name="sort" value={criteria.sort} />}
    {criteria.q && <input type="hidden" name="q" value={criteria.q} />}
    {criteria.limit !== 20 && <input type="hidden" name="limit" value={criteria.limit} />}
    <div className="catalogue-primary-filters">
      <div className="catalogue-select-label">
        <label htmlFor="catalogue-brand">Marque</label>
        <div className="catalogue-brand-choice">
          <select id="catalogue-brand" className="site-select" name="brand" defaultValue={appliedBrand}
            form={brandFormId} ref={readNativeChoice}
            onChange={event => { setFailedBrand(""); setBrand(event.currentTarget.value); setModel(""); }}>
            <option value="">Toutes les marques</option>
            {brand && !brands.includes(brand) && <option>{brand}</option>}
            {brands.map(option => <option key={option}>{option}</option>)}
          </select>
          <Button form={brandFormId} type="submit" variant="secondary">Appliquer la marque</Button>
        </div>
        <input type="hidden" name="brand" value={brand} />
      </div>
      <div className="catalogue-select-label">
        <label htmlFor="catalogue-model">Modèle</label>
        <select id="catalogue-model" className="site-select" name="model" value={model}
          aria-busy={modelBusy} disabled={!brand || needsModels} onChange={event => setModel(event.currentTarget.value)}>
          <option value="">{modelBusy ? "Chargement des modèles…" : brand ? "Tous les modèles" : "Choisir une marque"}</option>
          {model && !models.includes(model) && <option>{model}</option>}
          {models.map(option => <option key={option}>{option}</option>)}
        </select>
        {modelError && <div className="aw-field__hint" role="status">Modèles indisponibles. <Button type="button" variant="secondary" onClick={() => {
          setFailedBrand(""); setAttempt(value => value + 1);
        }}>Réessayer</Button></div>}
      </div>
      <RangeFields label="Prix en euros" unit="€" lowerName="priceMin" upperName="priceMax"
        lower={criteria.priceMin} upper={criteria.priceMax} min={0} max={numericFilterLimits.priceMax[1]} />
    </div>
    <details className="catalogue-filters">
      <summary>
        <span className="catalogue-filter-title"><FilterIcon />Filtres {active > 0 && <span>({active})</span>}</span>
        <span className="catalogue-filter-topics">{criteria.source ? "Pays, énergie, kilométrage…" : "Énergie, boîte, kilométrage…"}</span>
        <ChevronLeftIcon className="catalogue-filter-chevron" />
      </summary>
      {criteria.source && <CountryFilters countries={countries} selected={criteria.pays} />}
      <div className="catalogue-filter-section">
        <h2>Motorisation et carrosserie</h2>
        <div className="catalogue-filter-fields catalogue-technical-fields">
          <ChoiceField source={criteria.source} name="fuel" label="Énergie" emptyLabel="Toutes les énergies" options={filterOptions.fuel} selected={criteria.fuel} />
          <ChoiceField source={criteria.source} name="gearbox" label="Boîte de vitesses" emptyLabel="Toutes les boîtes" options={filterOptions.gearbox} selected={criteria.gearbox} />
          <ChoiceField source={criteria.source} name="body" label="Carrosserie" emptyLabel="Toutes les carrosseries" options={filterOptions.body} selected={criteria.body} />
        </div>
      </div>
      <div className="catalogue-filter-section">
        <h2>Année et kilométrage</h2>
        <div className="catalogue-filter-fields">
          <RangeFields label="Année" unit="Année" lowerName="yearMin" upperName="yearMax"
            lower={criteria.yearMin} upper={criteria.yearMax} min={numericFilterLimits.yearMin[0]} max={numericFilterLimits.yearMax[1]} />
          <RangeFields label="Kilométrage" unit="km" lowerName="kmMin" upperName="kmMax"
            lowerLabel="Kilométrage minimal" upperLabel="Kilométrage maximal"
            lower={criteria.kmMin} upper={criteria.kmMax} min={0} max={numericFilterLimits.kmMax[1]} />
        </div>
      </div>
      <details className="catalogue-refinements" open={Boolean(criteria.color || criteria.upholstery ||
        criteria.doors !== undefined || criteria.seatsMin !== undefined || criteria.seatsMax !== undefined)}>
        <summary>Habitacle et finition <ChevronLeftIcon className="catalogue-filter-chevron" /></summary>
        <div className="catalogue-filter-fields catalogue-interior-fields">
          <ChoiceField source={criteria.source} name="color" label="Couleur extérieure" emptyLabel="Toutes les couleurs" options={filterOptions.color} selected={criteria.color} />
          {!criteria.source && <><ChoiceField source={criteria.source} name="upholstery" label="Sellerie" emptyLabel="Toutes les selleries" options={filterOptions.upholstery} selected={criteria.upholstery} />
          <Field id="doors" name="doors" label="Nombre de portes" type="number" inputMode="numeric"
            placeholder="Toutes" min={numericFilterLimits.doors[0]} max={numericFilterLimits.doors[1]} defaultValue={criteria.doors} />
          <RangeFields label="Nombre de places" unit="Places" lowerName="seatsMin" upperName="seatsMax"
            lower={criteria.seatsMin} upper={criteria.seatsMax} min={numericFilterLimits.seatsMin[0]} max={numericFilterLimits.seatsMax[1]} /></>}
        </div>
      </details>
      {!criteria.source && <div className="catalogue-filter-section">
        <h2>Historique</h2>
        <div className="catalogue-filter-options">
          <CheckFilter name="firstOwner" label="Première main" selected={criteria.firstOwner} />
          <CheckFilter name="inspectionValid" label="Contrôle technique valide" selected={criteria.inspectionValid} />
          <CheckFilter name="serviceBook" label="Carnet d’entretien" selected={criteria.serviceBook} />
        </div>
      </div>}
      <div className="catalogue-filter-section">
        <h2>Annonce</h2>
        <div className="catalogue-filter-options">
          <CheckFilter name="hasPrice" label="Prix de vente renseigné" selected={criteria.hasPrice} />
          <CheckFilter name="hasPhotos" label="Avec photos" selected={criteria.hasPhotos} />
        </div>
      </div>
    </details>
    <div className="catalogue-filter-submit">
      {criteria.source && <span className="catalogue-count">
        {preview === "Calcul en cours…" && <span aria-hidden="true">{preview}</span>}
        <span role="status" aria-atomic="true">{preview === "Calcul en cours…" ? "" : preview}</span>
      </span>}
      <Button type="submit">Appliquer les filtres</Button>
    </div>
  </form>;

  return <>
    <NativeBrandForm criteria={criteria} />
    {filters}
  </>;
}

export function SortResults({ criteria }: { criteria: PageWindow }) {
  return <form className="catalogue-sort" action="/catalogue" method="get" aria-label="Ordre des annonces">
    {criteria.pays?.map(code => <input key={code} type="hidden" name="pays" value={code} />)}
    {Object.entries(criteria).map(([key, value]) => value !== undefined && key !== "pays" && key !== "after" && key !== "trail" && key !== "sort"
      && !(key === "limit" && value === 20) && <input key={key} type="hidden" name={key} value={value} />)}
    <label htmlFor="catalogue-sort">Trier par</label>
    <div className="catalogue-sort-choice">
      <select id="catalogue-sort" className="site-select" name="sort" defaultValue={criteria.sort ?? "default"}>
        {Object.entries(sortLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <ChevronLeftIcon />
    </div>
    <Button variant="secondary" type="submit" aria-label="Appliquer le tri">Appliquer</Button>
  </form>;
}
