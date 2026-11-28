"use client";

import { useEffect, type ComponentProps } from "react";
import { resultHref } from "../../catalogue/result-page";

const focusFragment = /^#annonce-consultee-([1-9][0-9]{0,19})(#.*)?$/u;

// Consume the transient focus fragment even when the returning list is empty.
export function RestoreResultFocus() {
  useEffect(() => {
    const match = focusFragment.exec(location.hash);
    if (!match) return;
    history.replaceState(history.state, "", location.pathname + location.search + (match[2] ?? ""));
    const target = document.getElementById("annonce-" + match[1]) ?? document.getElementById("catalogue");
    target?.focus();
  }, []);
  return null;
}

export function ResultLink({ path, search, ids, returnFocus, retry, ...props }: ComponentProps<"a"> & {
  path: string; search: string; ids?: string; returnFocus?: string; retry?: boolean;
}) {
  function refresh(link: HTMLAnchorElement | null) {
    if (!link) return;
    // Only the browser knows the original percent escapes and fragment.
    const hash = location.hash.replace(focusFragment, "$2");
    link.href = resultHref(path, location.search, hash, ids);
  }
  return <a {...props} href={resultHref(path, search, "", ids)} ref={refresh}
    onContextMenu={event => refresh(event.currentTarget)} onAuxClick={event => refresh(event.currentTarget)}
    onClick={event => {
      refresh(event.currentTarget);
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
