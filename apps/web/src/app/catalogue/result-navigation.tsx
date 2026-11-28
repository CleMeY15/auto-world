import { ChevronLeftIcon } from "@auto-world/design-system";
import { ResultLink } from "./result-link";

export function ResultNavigation({ ids, id, search }: { ids: string[]; id: string; search: string }) {
  const index = ids.indexOf(id);
  const sequence = ids.join(",");
  function adjacent(neighbor: string, rel: "prev" | "next", label: string) {
    return <ResultLink className="site-nav" rel={rel} ids={sequence}
      path={"/catalogue/" + neighbor} search={search}>{label}</ResultLink>;
  }
  return <>
    <ResultLink className="site-nav catalogue-back" path="/catalogue" search={search} returnFocus={id}><ChevronLeftIcon />Retour aux annonces</ResultLink>
    <nav className="catalogue-detail-navigation" aria-label="Annonces de cette page">
      <span>Annonce {index + 1} sur {ids.length}</span>
      {index > 0 && adjacent(ids[index - 1]!, "prev", "Annonce précédente")}
      {index + 1 < ids.length && adjacent(ids[index + 1]!, "next", "Annonce suivante")}
    </nav>
  </>;
}
