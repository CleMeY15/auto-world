type Environment = Readonly<Record<string, string | undefined>>;

export function leboncoinCatalogueEnabled(): boolean {
  return process.env.LEBONCOIN_CATALOGUE_ENABLED === "1";
}

export function privateCatalogEnabled(environment: Environment = process.env): boolean {
  return environment.NODE_ENV === "production" && environment.AUTOFIND_PRIVATE_CATALOG === "1";
}
