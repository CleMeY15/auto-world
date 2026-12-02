"use client";

import type { MouseEvent } from "react";

/**
 * Skip link that moves focus to the main content without touching the URL fragment.
 * The calculator keeps its shared state in the fragment (`#carte-grise?…`): a plain
 * `href="#main"` would replace it and reset the form. `href` stays as the no-JS fallback.
 */
export function SkipToMain({ target = "main" }: { readonly target?: string }) {
  function skip(event: MouseEvent<HTMLAnchorElement>) {
    const main = document.getElementById(target);
    if (main === null) return;
    event.preventDefault();
    main.focus();
    main.scrollIntoView({ block: "start" });
  }
  return <a className="site-skip" href={`#${target}`} onClick={skip}>Aller au contenu</a>;
}
