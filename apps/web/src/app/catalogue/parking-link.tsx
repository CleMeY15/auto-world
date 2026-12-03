export function ParkingLink({ url, title, primary = false }: { url?: string | null; title?: string; primary?: boolean }) {
  return url ? <a className={primary ? "aw-button catalogue-source-link" : "site-nav"} href={url}
    target="_blank" rel="noopener noreferrer nofollow" aria-label={`Voir l'annonce sur Le Parking${title ? " · " + title : ""} (nouvel onglet)`}>Voir l'annonce sur Le Parking</a> : null;
}
