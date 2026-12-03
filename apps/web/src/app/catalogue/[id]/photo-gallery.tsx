"use client";

import { useRef, useState } from "react";
import { Button } from "@auto-world/design-system";

function Photograph({ url, alt, source, linkPhotos, onSwipe }: { url: string; alt: string; source: string; linkPhotos: boolean; onSwipe?: (step: number) => void }) {
  const touchStart = useRef<{ id: number; x: number; y: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed" | "offline">("loading");
  const failed = status === "failed" || status === "offline";

  function unavailable() {
    setStatus(window.navigator.onLine ? "failed" : "offline");
  }

  return <>
    <div className="catalogue-photo-frame" ref={frame} tabIndex={-1} role="group" aria-label={alt}>
      {failed ? <div className="catalogue-photo-message">
        <p role="status">{status === "offline" ? "Vous êtes hors connexion." : "Cette photo est indisponible."}</p>
        <Button variant="secondary" onClick={() => {
          frame.current?.focus();
          setStatus("loading");
        }}>Réessayer</Button>
      </div> : <>
        {status === "loading" && <span role="status">Chargement de la photo…</span>}
        <img src={url} alt={alt} referrerPolicy="no-referrer" decoding="async"
          className={onSwipe ? "catalogue-card-swipe" : undefined}
          onPointerDown={event => {
            touchStart.current = onSwipe && event.pointerType === "touch" && event.isPrimary
              ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
          }}
          onPointerCancel={() => { touchStart.current = null; }}
          onPointerUp={event => {
            const start = touchStart.current;
            touchStart.current = null;
            if (!start || start.id !== event.pointerId) return;
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) onSwipe?.(dx < 0 ? 1 : -1);
          }}
          ref={image => {
            if (!image?.complete) return;
            if (image.naturalWidth > 0) setStatus("ready");
            else unavailable();
          }}
          onLoad={() => setStatus("ready")}
          onError={unavailable} />
      </>}
    </div>
    {linkPhotos && <a className="site-nav" href={url} target={source === "Le Parking" ? "_blank" : undefined}
      aria-label={source === "Le Parking" ? "Ouvrir cette photo sur Le Parking (nouvel onglet)" : undefined}
      rel={source === "Le Parking" ? "noopener noreferrer nofollow" : "external noreferrer"} referrerPolicy="no-referrer">Ouvrir cette photo sur {source}</a>}
  </>;
}

export function PhotoGallery({ photos, label, linkPhotos = true, source = "Leboncoin" }: { photos: readonly string[]; label: string; linkPhotos?: boolean; source?: string }) {
  const [index, setIndex] = useState(0);
  const url = photos[index];
  function move(step: number) {
    setIndex(current => Math.max(0, Math.min(photos.length - 1, current + step)));
  }

  if (!url) return null;
  return <div id="catalogue-gallery-view" className="catalogue-gallery">
    <figure>
      <figcaption aria-live="polite" aria-atomic="true">Photo {index + 1} sur {photos.length} · {source}</figcaption>
      <Photograph linkPhotos={linkPhotos} source={source} key={url} url={url} alt={`${label}, photo ${index + 1}`} onSwipe={photos.length > 1 ? move : undefined} />
      {photos.length > 1 && <div role="group" aria-label="Navigation entre les photos" className="catalogue-photo-controls"
        onKeyDown={event => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          move(event.key === "ArrowRight" ? 1 : -1);
        }}>
        <Button variant="secondary" aria-disabled={index === 0}
          onClick={() => move(-1)}>Précédente</Button>
        <Button variant="secondary" aria-disabled={index + 1 === photos.length}
          onClick={() => move(1)}>Suivante</Button>
      </div>}
      {!linkPhotos && photos.length > 1 && <div role="group" aria-label="Choisir une photo" className="catalogue-photo-controls">
        {photos.map((photo, position) => <Button key={photo} variant="secondary" data-photo-src={photo} aria-pressed={index === position} onClick={() => setIndex(position)}>
          Photo {position + 1} sur {photos.length}
        </Button>)}
      </div>}
    </figure>
  </div>;
}
