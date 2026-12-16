import { ParkingLink } from "../parking-link";
import type { Publication } from "../../../catalogue/reader";
import { windowPath } from "../../../catalogue/window";
import { FavoriteButton, FavoriteNotice } from "../favorites";
import { MemberLink } from "../member-link";
import { formatDate, formatKm, formatPrice } from "../format";
import { PhotoGallery } from "./photo-gallery";
import { PriceHistorySection } from "./price-history";

export function ParkingPublication({ item }: { item: Publication }) {
  const parking = item.parking!;
  return <article className="catalogue-publication">
    <header className="catalogue-detail-heading">
      <h1>{item.label}</h1>
      <p>Le Parking · N° {item.id.slice(3)}{parking.sponsored && " · Annonce sponsorisée"}</p>
      <div className="catalogue-favorite-actions">
        <FavoriteButton id={item.id} label={item.label} />
        <MemberLink path={windowPath({ source: "leparking", limit: 20 }, item.id)} subject="la fiche" />
      </div>
      <FavoriteNotice />
    </header>
    <div className="catalogue-detail-grid">
      <div className="catalogue-detail-media">{item.photos.length
        ? <PhotoGallery linkPhotos={Boolean(parking.detailUrl)} source="Le Parking" label={item.label} photos={item.photos} />
        : <div className="catalogue-without-photo">Aucune photo disponible</div>}</div>
      <section className="catalogue-detail-summary" aria-label="Détails de l’annonce">
        <p className="catalogue-detail-price">{formatPrice(item)}</p>
        {parking.oldPrice !== null && <p>Ancien prix déclaré par le vendeur <del>{formatPrice({ ...item, price: parking.oldPrice })}</del></p>}
        <div className="catalogue-detail-actions">
          {parking.detailUrl ? <ParkingLink primary url={parking.detailUrl} /> : <p>Lien vers l'annonce d'origine indisponible</p>}
        </div>
        {parking.priceHistoryEnabled && <PriceHistorySection key={item.id} id={item.id} />}
        <dl className="catalogue-facts">
          {item.year !== null && <div><dt>Année</dt><dd>{item.year}</dd></div>}
          {item.km !== null && <div><dt>Kilométrage</dt><dd>{formatKm(item.km)}</dd></div>}
          <div><dt>Dernière observation</dt><dd><time dateTime={item.observedAt}>{formatDate(item.observedAt)}</time></dd></div>
          {parking.dates.map(([name, value]) => <div key={name}><dt>{name}</dt><dd><time dateTime={value}>{formatDate(value)}</time></dd></div>)}
          {parking.facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
      </section>
    </div>
    {parking.detailUrl && item.photos.length > 1 && <details className="catalogue-photos">
      <summary>Liens vers les photos ({item.photos.length})</summary>
      <ol aria-label="Photos de l’annonce Le Parking">{item.photos.map((url, index) =>
        <li key={index}><a className="site-nav" href={url} target="_blank" rel="noopener noreferrer nofollow"
          referrerPolicy="no-referrer">Photo {index + 1} sur {item.photos.length} (nouvel onglet)</a></li>
      )}</ol>
    </details>}
  </article>;
}
