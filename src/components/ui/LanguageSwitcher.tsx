"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { LOCALES, LOCALE_COOKIE, LOCALE_INFO, type Locale } from "@/i18n/config";
import { useT } from "@/i18n/client";

/** Small flag for a language. Drawn as SVG: Windows has no flag emoji. */
export function Flag({ locale, className = "h-3.5 w-5" }: { locale: Locale; className?: string }) {
  const id = useId().replace(/:/g, "");
  const common = { viewBox: "0 0 30 20", className: `${className} shrink-0 rounded-[3px] ring-1 ring-black/10`, "aria-hidden": true, preserveAspectRatio: "none" } as const;
  if (locale === "lv") {
    return (
      <svg {...common}>
        <rect width="30" height="20" fill="#9E3039" />
        <rect y="8" width="30" height="4" fill="#fff" />
      </svg>
    );
  }
  if (locale === "ru") {
    return (
      <svg {...common}>
        <rect width="30" height="20" fill="#fff" />
        <rect y="6.67" width="30" height="6.67" fill="#0039A6" />
        <rect y="13.33" width="30" height="6.67" fill="#D52B1E" />
      </svg>
    );
  }
  // United Kingdom
  return (
    <svg {...common} viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice">
      <clipPath id={`${id}t`}>
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id}t)`} stroke="#C8102E" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

/** Remembers the language for a year and updates <html lang> at once (the server re-renders the rest). */
function saveLocale(locale: Locale) {
  const secure = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${secure}`;
  document.documentElement.lang = locale;
}

/**
 * Language menu for the top-right corner. The choice is stored in a cookie
 * (one year) and the page is re-rendered on the server in the new language.
 */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        rootRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function choose(locale: Locale) {
    setOpen(false);
    if (locale === t.locale) return;
    saveLocale(locale);
    startTransition(() => router.refresh());
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        title={t("nav.language")}
        className={`flex h-9 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-ink-soft transition hover:bg-surface-2 hover:text-ink ${pending ? "opacity-60" : ""}`}
      >
        <Flag locale={t.locale} />
        <span data-code className="hidden sm:inline">{LOCALE_INFO[t.locale].short}</span>
        <span className="sr-only">{` ${t("nav.language")}: ${LOCALE_INFO[t.locale].name}`}</span>
      </button>
      {open && (
        <ul
          id={menuId}
          className="absolute right-0 top-full z-50 mt-1.5 min-w-40 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-lg"
        >
          {LOCALES.map((l) => (
            <li key={l}>
              <button
                type="button"
                lang={l}
                onClick={() => choose(l)}
                aria-current={l === t.locale ? "true" : undefined}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-surface-2 ${l === t.locale ? "font-semibold text-ink" : "text-ink-soft"}`}
              >
                <Flag locale={l} />
                <span>{LOCALE_INFO[l].name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
