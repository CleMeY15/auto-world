import type {
  BodyType,
  CountryCode,
  ExtractedField,
  FuelType,
  Gearbox,
  ListingAnalysisV1,
  ListingCheck,
  ListingFieldName,
  ListingRequest,
  MissingReason,
} from "@auto-world/listing-parser";

export const FIELD_LABELS: Readonly<Record<ListingFieldName, string>> = {
  make: "Marque",
  model: "Modèle",
  registration: "Mise en circulation",
  mileage: "Kilométrage",
  price: "Prix",
  fuel: "Énergie",
  gearbox: "Boîte de vitesses",
  power: "Puissance",
  body: "Carrosserie",
  country: "Pays",
  postalCode: "Code postal",
};

/** Used in sentences: "Pouvez-vous confirmer le kilométrage ?" */
const FIELD_NOUNS: Readonly<Record<ListingFieldName, string>> = {
  make: "la marque",
  model: "le modèle",
  registration: "la date de mise en circulation",
  mileage: "le kilométrage",
  price: "le prix",
  fuel: "l’énergie",
  gearbox: "la boîte de vitesses",
  power: "la puissance",
  body: "la carrosserie",
  country: "le pays où se trouve le véhicule",
  postalCode: "le code postal",
};

export const FUEL_LABELS: Readonly<Record<FuelType, string>> = {
  petrol: "Essence",
  diesel: "Diesel",
  hybrid: "Hybride",
  plug_in_hybrid: "Hybride rechargeable",
  electric: "Électrique",
  lpg: "GPL",
  cng: "GNV",
  ethanol: "Superéthanol E85",
  hydrogen: "Hydrogène",
};

export const GEARBOX_LABELS: Readonly<Record<Gearbox, string>> = { manual: "Manuelle", automatic: "Automatique" };

export const BODY_LABELS: Readonly<Record<BodyType, string>> = {
  city_car: "Citadine",
  hatchback: "Compacte",
  sedan: "Berline",
  wagon: "Break",
  suv: "SUV",
  coupe: "Coupé",
  convertible: "Cabriolet",
  mpv: "Monospace",
  van: "Utilitaire",
  pickup: "Pick-up",
};

export const COUNTRY_LABELS: Readonly<Record<CountryCode, string>> = {
  FR: "France",
  DE: "Allemagne",
  CH: "Suisse",
  BE: "Belgique",
  LU: "Luxembourg",
  AT: "Autriche",
  IT: "Italie",
  ES: "Espagne",
  NL: "Pays-Bas",
  GB: "Royaume-Uni",
  KR: "Corée du Sud",
  US: "États-Unis",
};

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export function formatInteger(value: number): string {
  return integer.format(value);
}

export function formatPrice(amountMinor: number, currency: string): string {
  const exponent = currency === "KRW" ? 0 : 2;
  const amount = amountMinor / 10 ** exponent;
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency,
    minimumFractionDigits: amountMinor % 100 === 0 || exponent === 0 ? 0 : 2,
    maximumFractionDigits: exponent,
  }).format(amount);
}

export function formatFieldValue<K extends ListingFieldName>(field: Pick<ExtractedField<K>, "field" | "value">): string {
  const value = field.value as unknown;
  switch (field.field) {
    case "make":
    case "model":
      return (value as { label: string }).label;
    case "registration": {
      const registration = value as { year: number; month?: number; kind: string };
      const date = registration.month === undefined ? String(registration.year) : `${MONTHS[registration.month - 1]} ${registration.year}`;
      if (registration.kind === "model_year") return `Année-modèle ${date}`;
      if (registration.kind === "year") return `${date} (année du véhicule)`;
      return date;
    }
    case "mileage": {
      const mileage = value as { km: number; declared: { amount: number; unit: "km" | "mi" } };
      return mileage.declared.unit === "mi"
        ? `${formatInteger(mileage.declared.amount)} miles (soit environ ${formatInteger(mileage.km)} km)`
        : `${formatInteger(mileage.km)} km`;
    }
    case "price": {
      const price = value as { amountMinor: number; currency: string };
      return formatPrice(price.amountMinor, price.currency);
    }
    case "fuel":
      return FUEL_LABELS[value as FuelType];
    case "gearbox":
      return GEARBOX_LABELS[value as Gearbox];
    case "power": {
      const power = value as { kw: number; declared: readonly { amount: number; unit: string }[] };
      const declared = power.declared.map((item) => `${formatInteger(item.amount)} ${item.unit}`);
      if (declared.length > 1) return `${declared[0]} (${declared.slice(1).join(", ")})`;
      return power.declared[0]?.unit === "kW" ? declared[0]! : `${declared[0]} (soit environ ${formatInteger(power.kw)} kW)`;
    }
    case "body":
      return BODY_LABELS[value as BodyType];
    case "country":
      return COUNTRY_LABELS[value as CountryCode];
    default:
      return String(value);
  }
}

export const MISSING_REASON_COPY: Readonly<Record<MissingReason, string | undefined>> = {
  absent: undefined,
  conflicting: "Plusieurs valeurs différentes : voir « À vérifier ».",
  ambiguous: "Le texte ne permet pas de trancher.",
  unrecognized: "Nom non reconnu dans le référentiel.",
};

const thousands = (value: number | undefined) => formatInteger(value ?? 0);

export function checkMessage(check: ListingCheck): string {
  const { params } = check;
  switch (check.id) {
    case "mileage_per_year_high":
      return `Environ ${thousands(params.kmPerYear)} km par an depuis la mise en circulation, au-dessus de ${thousands(params.threshold)} km. C’est possible pour un gros rouleur : les factures et les contrôles techniques permettent de le confirmer.`;
    case "mileage_per_year_low":
      return `Environ ${thousands(params.kmPerYear)} km par an depuis la mise en circulation, sous ${thousands(params.threshold)} km. Les relevés des contrôles techniques permettent de confirmer ce faible usage.`;
    case "registration_in_future":
      return `La date de mise en circulation (${params.year}) est postérieure à aujourd’hui. Il peut s’agir d’une faute de frappe.`;
    case "registration_outside_model_range":
      return `${params.year} est en dehors des années de production de ce modèle dans le référentiel (${params.from} à ${params.to}). Comparez avec la carte grise.`;
    case "registration_years_differ":
      return `Deux années différentes apparaissent (${params.first} et ${params.second}). La carte grise indique la date de première mise en circulation.`;
    case "power_units_mismatch":
    {
      const unit = params.hp === 1 ? "hp" : "ch";
      return `${thousands(params.kw)} kW correspondent à environ ${thousands(params.expected)} ${unit}, alors que l’annonce indique ${thousands(params.declared)} ${unit}. La puissance exacte figure sur la carte grise.`;
    }
    case "price_absent":
      return "Aucun prix de vente n’apparaît clairement dans le texte.";
    case "price_ambiguous":
      return `Plusieurs montants peuvent correspondre au prix (${params.count}). Aucun n’a été retenu.`;
    case "price_currency_ambiguous":
      return "Le montant est écrit avec « $ » sans préciser la devise. Aucun prix n’a été retenu.";
    case "price_monthly_only":
      return "Seule une mensualité de location ou de crédit est indiquée, pas le prix de vente.";
    case "conflicting_values":
      return `${FIELD_LABELS[check.fields[0] ?? "price"]} : l’annonce mentionne plusieurs valeurs différentes. Aucune n’a été retenue.`;
    case "instruction_like_text":
      return "Le texte contient une phrase qui s’adresse à un programme automatique. Elle n’a aucun effet : l’analyse ne suit jamais une consigne écrite dans une annonce.";
    default:
      return "Point à vérifier.";
  }
}

export interface RequestCopy {
  readonly text: string;
  readonly link?: { readonly href: string; readonly label: string };
}

export function requestCopy(request: ListingRequest): RequestCopy {
  switch (request.id) {
    case "ask_make_model": return { text: "Quels sont la marque, le modèle et la version exacts ?" };
    case "ask_registration": return { text: "Quelle est la date de première mise en circulation ?" };
    case "ask_mileage": return { text: "Quel est le kilométrage actuel au compteur ?" };
    case "ask_price": return { text: "Quel est le prix de vente demandé, frais compris ?" };
    case "ask_fuel": return { text: "Quelle est l’énergie du véhicule (essence, diesel, hybride, électrique…) ?" };
    case "ask_gearbox": return { text: "La boîte de vitesses est-elle manuelle ou automatique ?" };
    case "ask_power": return { text: "Quelle est la puissance du moteur, en kW ou en ch ?" };
    case "ask_location": return { text: "Où le véhicule peut-il être vu ?" };
    case "confirm_value": return { text: `Pouvez-vous confirmer ${FIELD_NOUNS[request.field ?? "price"]} ?${request.multipleValues ? " L’annonce mentionne plusieurs valeurs." : ""}` };
    case "ask_mileage_history": return { text: "Comment le véhicule a-t-il été utilisé ? Pouvez-vous montrer les relevés de kilométrage (contrôles techniques, factures) ?" };
    case "ask_owners": return { text: "Combien de propriétaires le véhicule a-t-il eus ?" };
    case "registration_certificate": return { text: "Certificat d’immatriculation (carte grise) au nom du vendeur" };
    case "inspection_report": return { text: "Procès-verbal du contrôle technique de moins de six mois" };
    case "administrative_status": return { text: "Rapport HistoVec ou certificat de situation administrative", link: { href: "/historique-vehicule", label: "Comment l’obtenir" } };
    case "maintenance_invoices": return { text: "Carnet et factures d’entretien" };
    case "timing_belt_proof": return { text: "Facture du remplacement de la courroie ou de la chaîne de distribution" };
    case "battery_health_report": return { text: "Certificat d’état de santé de la batterie, daté et émis par un organisme identifié" };
    case "import_documents": return { text: "Pièces d’importation : titre étranger, certificat de conformité, justificatif d’achat", link: { href: "/importation", label: "Préparer le dossier d’importation" } };
    case "spare_key": return { text: "Double des clés" };
    default: return { text: "Élément à demander" };
  }
}

/** Plain text for the clipboard. Never includes listing text. */
export function questionsText(analysis: ListingAnalysisV1): string {
  const questions = analysis.requests.filter((request) => request.kind === "question").map((request) => `- ${requestCopy(request).text}`);
  const documents = analysis.requests.filter((request) => request.kind === "document").map((request) => `- ${requestCopy(request).text}`);
  return ["Questions pour le vendeur :", ...questions, "", "Documents à demander :", ...documents].join("\n");
}

export function vehicleTitle(analysis: ListingAnalysisV1): string | undefined {
  const make = analysis.fields.make?.value.label;
  const model = analysis.fields.model?.value.label;
  return make === undefined ? undefined : [make, model].filter(Boolean).join(" ");
}

export function summaryText(analysis: ListingAnalysisV1, ignored: readonly string[] = []): string {
  const values = Object.values(analysis.fields);
  const declared = values.filter((field) => field.origin === "declared").length;
  const supplied = values.length - declared;
  const pending = analysis.suggestions.filter((suggestion) => !ignored.includes(suggestion.id));
  const pendingFields = new Set(pending.map((suggestion) => suggestion.field));
  const missing = analysis.missing.filter((item) => !pendingFields.has(item.field)).length;
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return [
    plural(declared, "information déclarée", "informations déclarées"),
    ...(supplied > 0 ? [plural(supplied, "valeur apportée par vous", "valeurs apportées par vous")] : []),
    ...(pending.length > 0 ? [plural(pending.length, "suggestion à confirmer", "suggestions à confirmer")] : []),
    plural(missing, "non précisée", "non précisées"),
    plural(analysis.checks.length, "point à vérifier", "points à vérifier"),
    plural(analysis.requests.length, "élément à demander", "éléments à demander"),
  ].join(" · ");
}

/** Shows only the host of a link the buyer pasted, and only for http(s). */
export function sourceHost(sourceUrl: string | undefined): string | undefined {
  if (sourceUrl === undefined || sourceUrl.trim() === "") return undefined;
  try {
    const url = new URL(sourceUrl.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.hostname : undefined;
  } catch {
    return undefined;
  }
}
