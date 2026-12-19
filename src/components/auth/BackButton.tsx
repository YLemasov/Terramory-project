"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { PAGES_SEEN_KEY } from "@/components/layout/HistoryTracker";

/**
 * "← Back" on the sign-in and registration pages, for people who changed
 * their mind. Returns to the previous page of this site; when the page was
 * opened directly (no history here), goes to ?next= or the map.
 */
export function BackButton({ className = "" }: { className?: string }) {
  const t = useT();
  const router = useRouter();

  function goBack() {
    let cameFromHere = false;
    try {
      cameFromHere =
        Number(sessionStorage.getItem(PAGES_SEEN_KEY) ?? "0") > 1 ||
        (document.referrer !== "" && new URL(document.referrer).origin === location.origin);
    } catch {}
    if (cameFromHere && history.length > 1) {
      router.back();
      return;
    }
    const next = new URLSearchParams(location.search).get("next");
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
  }

  return (
    <button
      type="button"
      onClick={goBack}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full pl-2 pr-3 text-sm text-ink-soft transition hover:bg-surface-2 hover:text-ink ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M19 12H5M11 18l-6-6 6-6" />
      </svg>
      {t("common.back")}
    </button>
  );
}
