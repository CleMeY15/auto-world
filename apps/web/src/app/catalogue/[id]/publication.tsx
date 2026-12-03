import { OfferPriceHistory } from "./offer-price-history";
import { ParkingPublication } from "./parking-publication";
import type { Publication } from "../../../catalogue/reader";
import { formatDate, formatKm } from "../format";
import { FavoriteButton, FavoriteNotice } from "../favorites";
import { MemberLink } from "../member-link";
import { formatBudgetEuros, publishedCents } from "../../../catalogue/decision-budget";
import { DecisionBudget } from "./decision-budget";
import "./decision-budget.css";
import { PhotoGallery } from "./photo-gallery";

export function PublicationDetail({ item }: { item: Publication }) {
  if (item.parking) return <ParkingPublication item={item} />;
  const price = publishedCents(item.price);
  const facts = ([
    ["Énergie", item.features.fuel], ["Boîte de vitesses", item.features.gearbox],
    ["Carrosserie", item.features.body], ["Couleur extérieure", item.features.color],
    ["Sellerie", item.features.upholstery], ["Nombre de portes", item.doors], ["Nombre de places", item.seats],
    ["Première main", item.firstOwner], ["Contrôle technique valide", item.inspectionValid],
    ["Carnet d’entretien", item.serviceBook],
  ] as const).filter(([, value]) => value != null);
  return (
    <article className="catalogue-publication">
      <header className="catalogue-detail-heading">
        <h1>{item.label}</h1>
        <p>Annonce Leboncoin <span>·</span> N° {item.id}</p>
        <div className="catalogue-favorite-actions">
          <FavoriteButton id={item.id} label={item.label} />
          <MemberLink key={item.id} path={`/catalogue/${item.id}`} subject="la fiche" />
        </div>
        <FavoriteNotice />
      </header>
      <div className="catalogue-detail-grid">
        <div className="catalogue-detail-media">
          {item.photos.length > 0
            ? <PhotoGallery label={item.label} photos={item.photos} />
            : <div className="catalogue-without-photo">Aucune photo disponible</div>}
        </div>
        <section className="catalogue-detail-summary" aria-labelledby="catalogue-price-label">
          <h2 id="catalogue-price-label">Prix de vente · source Leboncoin</h2>
          <p className={item.price === null ? "catalogue-detail-price catalogue-price-unknown" : "catalogue-detail-price"}>{price === null ? (item.dateKind === "file_export" ? "Prix à confirmer" : "Prix non renseigné") : formatBudgetEuros(price)}</p>
          <dl className="catalogue-facts">
            <div><dt>Année</dt><dd>{item.year ?? "Non renseignée"}</dd></div>
            <div><dt>Kilométrage</dt><dd>{item.km !== null ? formatKm(item.km) : "Non renseigné"}</dd></div>
            <div><dt>{item.dateKind === "file_export" ? "Exportée le" : "Observée le"}</dt>
              <dd><time dateTime={item.observedAt}>{formatDate(item.observedAt)}</time></dd></div>
          </dl>
          <p className="decision-evidence">Date de la publication affichée, pas nécessairement la dernière observation. La disponibilité et le prix restent à confirmer auprès du vendeur.</p>
          <div className="catalogue-detail-actions">
            <a className="aw-button catalogue-source-link" href={item.sourceUrl}
              referrerPolicy="no-referrer" rel="external noreferrer">Voir l’annonce sur Leboncoin</a>
            <a className="site-nav" href="/historique-vehicule" target="_blank" rel="noopener noreferrer">
              Demander l’historique au vendeur · Guide HistoVec (nouvel onglet)
            </a>
          </div>
        </section>
      </div>
      {item.offerPriceHistory && <OfferPriceHistory key={item.id} id={item.id} />}
      <DecisionBudget id={item.id} price={item.price} />
      <details className="decision-features">
        <summary>Caractéristiques publiées</summary>
        {facts.length === 0 ? <p>Aucune caractéristique supplémentaire renseignée.</p> : <dl className="catalogue-facts">
          {facts.map(([label, value]) => <div key={label}>
            <dt>{label}</dt><dd>{typeof value === "boolean" ? (value ? "Oui" : "Non") : value}</dd>
          </div>)}
        </dl>}
      </details>
      {item.photos.length > 0 && <details className="catalogue-photos">
        <summary>Liens vers les photos ({item.photos.length})</summary>
        <ol aria-label="Photos de l’annonce Leboncoin">{item.photos.map((url, index) =>
          <li key={url}><a className="site-nav" href={url} referrerPolicy="no-referrer" rel="external noreferrer">Photo {index + 1}</a></li>
        )}</ol>
      </details>}
    </article>
  );
}
