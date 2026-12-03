export function ParkingLink({ url, primary = false }: { url?: string | null; primary?: boolean }) {
  return url ? <a className={primary ? "aw-button catalogue-source-link" : "site-nav"} href={url}
    target="_blank" rel="noopener noreferrer nofollow" aria-label="Voir l'annonce sur Le Parking (nouvel onglet)">Voir l'annonce sur Le Parking</a> : null;
}
