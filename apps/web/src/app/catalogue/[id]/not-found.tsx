"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { resultPageIds } from "../../../catalogue/result-page";
import { ResultNavigation } from "../result-navigation";
import CatalogNotFound from "../not-found";

export default function MissingPublication() {
  const id = usePathname().split("/").at(-1) ?? "";
  const query = useSearchParams();
  const limit = Number(query.get("limit") ?? 20);
  const ids = !query.has("depuis") && Number.isInteger(limit) && limit > 0 && limit <= 100 && query.getAll("parcours").length === 1
    ? resultPageIds(query.get("parcours"), id, limit) : null;
  if (!ids) return <CatalogNotFound />;
  const criteria = new URLSearchParams(query.toString());
  criteria.delete("parcours");
  return <><ResultNavigation ids={ids} id={id} search={criteria.size ? "?" + criteria : ""} />
    <h1>Annonce introuvable</h1><p>Cette annonce n’est plus disponible.</p></>;
}
