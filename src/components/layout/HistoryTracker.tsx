"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

export const PAGES_SEEN_KEY = "terramory:pages-seen";
const LAST_PAGE_KEY = "terramory:last-page";

/**
 * Counts the pages of this site seen in the current tab (sessionStorage).
 * Client-side navigation does not update document.referrer, so this is how
 * the Back button on the sign-in page knows there is a page of ours to go back to.
 */
export function HistoryTracker() {
  const pathname = usePathname();
  useEffect(() => {
    try {
      // Count only real page changes (effects can run twice in development).
      if (sessionStorage.getItem(LAST_PAGE_KEY) === pathname) return;
      sessionStorage.setItem(LAST_PAGE_KEY, pathname);
      const seen = Number(sessionStorage.getItem(PAGES_SEEN_KEY) ?? "0");
      sessionStorage.setItem(PAGES_SEEN_KEY, String(seen + 1));
    } catch {}
  }, [pathname]);
  return null;
}
