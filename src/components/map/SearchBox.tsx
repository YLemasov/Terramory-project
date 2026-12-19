"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import type { GeoResult } from "@/lib/types";
import { IconClose, IconPin, IconSearch } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/primitives";

const ZOOM_BY_TYPE: Record<string, number> = { country: 4.5, state: 6.5, county: 8, city: 11.5, postcode: 13, suburb: 13.5, street: 15.5, building: 17, amenity: 17 };

export function zoomForResult(r: GeoResult) {
  return ZOOM_BY_TYPE[r.type ?? ""] ?? 14;
}

/** Parses "56.95, 24.10" style input so coordinates work even without a geocoding key. */
function parseCoords(q: string, label: string): GeoResult | null {
  const m = q.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { label: `${lat}, ${lon}`, line1: label, line2: `${lat}, ${lon}`, lat, lon, city: null, country: null, countryCode: null, type: "building" };
}

export function SearchBox({ near, onPick, className = "" }: { near?: { lat: number; lng: number }; onPick: (r: GeoResult) => void; className?: string }) {
  const t = useT();
  const id = useId();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [provider, setProvider] = useState<{ name: string; url: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState<{ loading: boolean; message: string | null }>({ loading: false, message: null });
  const nearRef = useRef(near);
  useEffect(() => {
    nearRef.current = near;
  });
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2 || parseCoords(query, "")) return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus({ loading: true, message: null });
      try {
        const n = nearRef.current;
        const params = new URLSearchParams({ q: query, limit: "6" });
        if (n) {
          params.set("lat", n.lat.toFixed(4));
          params.set("lon", n.lng.toFixed(4));
        }
        const res = await api<{ results: GeoResult[]; provider: { name: string; url: string } | null }>(`/api/geocode/search?${params}`, { signal: ctrl.signal });
        setResults(res.results);
        setProvider(res.provider);
        setActive(res.results.length ? 0 : -1);
        setStatus({ loading: false, message: res.results.length ? null : t("map.search.nothingFound", { query }) });
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setResults([]);
        const message =
          err instanceof ApiClientError && err.code === "GEOCODING_NOT_CONFIGURED"
            ? t("map.search.notConfigured")
            : err instanceof Error
              ? t.message(err.message)
              : t("map.search.failed");
        setStatus({ loading: false, message });
      }
    }, 320);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [q, t]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function pick(r: GeoResult) {
    onPick(r);
    setQ(r.line1 && r !== coords ? r.line1 : r.label);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(shownResults.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      if (shownResults[active]) {
        e.preventDefault();
        pick(shownResults[active]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  // Coordinates typed by the user are resolved locally (works without an API key).
  const coords = parseCoords(q.trim(), t("map.search.coordinates"));
  const shownResults: GeoResult[] = q.trim().length < 2 ? [] : coords ? [coords] : results;
  const shownStatus = coords || q.trim().length < 2 ? { loading: false, message: null } : status;
  const showList = open && q.trim().length >= 2 && (shownResults.length > 0 || shownStatus.message || shownStatus.loading);

  return (
    <div ref={wrap} className={`relative ${className}`}>
      <div className="flex h-11 items-center gap-2 rounded-full border border-line bg-surface px-3.5 transition focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
        <IconSearch className="size-[18px] shrink-0 text-muted" />
        <input
          role="combobox"
          aria-expanded={Boolean(showList)}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 && showList ? `${id}-opt-${active}` : undefined}
          aria-label={t("map.search.label")}
          placeholder={t("map.search.placeholder")}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 bg-transparent text-[0.95rem] text-ink placeholder:text-muted focus:outline-none"
        />
        {shownStatus.loading && <Spinner className="size-4 text-muted" />}
        {q && !shownStatus.loading && (
          <button type="button" onClick={() => { setQ(""); setResults([]); }} aria-label={t("map.search.clear")} className="grid size-6 place-items-center rounded-full text-muted hover:bg-surface-2">
            <IconClose className="size-4" />
          </button>
        )}
      </div>
      {showList && (
        <div className="absolute inset-x-0 top-12 z-40 overflow-hidden rounded-2xl border border-line bg-surface shadow-float animate-fade">
          <ul id={`${id}-list`} role="listbox" aria-label={t("map.search.results")} className="max-h-72 overflow-auto py-1 scroll-quiet">
            {shownResults.map((r, i) => (
              <li
                key={`${r.lat},${r.lon},${i}`}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(r)}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-start gap-2.5 px-3.5 py-2 ${i === active ? "bg-surface-2" : ""}`}
              >
                <IconPin className="mt-0.5 size-4 shrink-0 text-accent" />
                <span className="min-w-0">
                  <span className="block truncate text-sm text-ink">{r.line1 ?? r.label}</span>
                  {r.line2 && <span className="block truncate text-xs text-muted">{r.line2}</span>}
                </span>
              </li>
            ))}
          </ul>
          {shownStatus.message && <p className="px-3.5 py-2.5 text-sm text-muted" role="status">{shownStatus.message}</p>}
          {shownResults.length > 0 && shownResults[0] !== coords && (
            <p className="border-t border-line px-3.5 py-1.5 text-[11px] text-muted">
              {provider && (
                <>
                  {t("map.search.poweredBy")} <a href={provider.url} target="_blank" rel="noopener" className="underline">{provider.name}</a> ·{" "}
                </>
              )}
              © {t("nav.osmContributors")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
