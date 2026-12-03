"use client";

import { useCallback, useEffect, type ComponentProps, type SyntheticEvent } from "react";
import { resultHref } from "../../catalogue/result-page";

const focusFragment = /^#annonce-consultee-([1-9][0-9]{0,19}|lp-[A-Z0-9]{8})(#.*)?$/u;

// Consume the transient focus fragment even when the returning list is empty.
export function RestoreResultFocus() {
  useEffect(() => {
    const match = focusFragment.exec(location.hash);
    if (!match) return;
    history.replaceState(history.state, "", location.pathname + location.search + (match[2] ?? ""));
    // The server-rendered filters can already have focus before hydration.
    const active = document.activeElement;
    if (active && active !== document.body && active !== document.documentElement) return;
    const target = document.getElementById("annonce-" + match[1]) ?? document.getElementById("catalogue");
    target?.focus();
  }, []);
  return null;
}

export function ResultLink({ path, search, ids, fromResults, returnFocus, retry, ...props }: ComponentProps<"a"> & {
  path: string; search: string; ids?: string; fromResults?: boolean; returnFocus?: string; retry?: boolean;
}) {
  const captureAddress = useCallback((link: HTMLAnchorElement | null) => {
    if (!link) return;
    // Only the browser knows the original percent escapes and fragment.
    const hash = location.hash.replace(focusFragment, "$2");
    link.href = resultHref(path, location.search, hash, ids);
  }, [path, ids]);

  function refreshFromResults(event: SyntheticEvent<HTMLAnchorElement>) {
    // A skip link can change the list fragment. On a detail page, keep the
    // original search even if the detail address changes after hydration.
    if (fromResults) captureAddress(event.currentTarget);
  }

  return <a {...props} href={resultHref(path, search, "", ids)} ref={captureAddress}
    onContextMenu={refreshFromResults} onAuxClick={refreshFromResults}
    onClick={event => {
      refreshFromResults(event);
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (retry) {
        event.preventDefault();
        location.reload();
      } else if (returnFocus) {
        const target = new URL(event.currentTarget.href);
        target.hash = "#annonce-consultee-" + returnFocus + target.hash;
        event.preventDefault();
        location.assign(target.href);
      }
    }} />;
}
