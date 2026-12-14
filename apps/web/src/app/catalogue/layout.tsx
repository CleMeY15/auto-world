import { CatalogueFrame } from "./frame";
import { headers } from "next/headers";
import { validScope } from "../../catalogue/favorites";
import { leboncoinCatalogueEnabled, privateCatalogEnabled } from "../../catalogue/mode";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import "./catalogue.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Catalogue privé — AutoFindex", description: "Annonces automobiles observées par AutoFindex.",
  robots: { index: false, follow: false }, referrer: "no-referrer",
};
export default async function CatalogLayout({ children }: { children: ReactNode }) {
  if (!privateCatalogEnabled()) notFound();
  const incoming = await headers();
  const scope = incoming.get("x-aw-favorites-scope");
  return <CatalogueFrame parkingOnly={!leboncoinCatalogueEnabled()} member={incoming.get("x-aw-member-library") === "1"} scope={validScope(scope) ? scope : null}>{children}</CatalogueFrame>;
}
