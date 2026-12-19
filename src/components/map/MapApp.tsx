"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiClientError } from "@/lib/api-client";
import { CATEGORIES, type MapMode } from "@/lib/constants";
import type { ClientUser, GeoResult, MapPoint, MemoryDTO } from "@/lib/types";
import { useT } from "@/i18n/client";
import { MemoryForm } from "@/components/memory/MemoryForm";
import { IconDice, IconFilter, IconList, IconPlus, IconUser } from "@/components/ui/icons";
import { Logo } from "@/components/ui/icons";
import { Alert, Avatar, Button, ButtonLink, Spinner, inputClass } from "@/components/ui/primitives";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { Sheet } from "@/components/ui/Sheet";
import { ThemeToggle, useResolvedTheme } from "@/components/ui/theme";
import type { LatLng, MapHandle } from "./MapCanvas";
import { SearchBox, zoomForResult } from "./SearchBox";
import { StoriesPanelBody, type StoriesQuery } from "./StoriesPanel";

/**
 * MapLibre (~1 MB of JavaScript) is loaded after the first render, so the
 * panel, search and buttons appear and become usable immediately.
 */
const MapCanvas = dynamic(() => import("./MapCanvas").then((m) => m.MapCanvas), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-[var(--map-bg)]" aria-hidden="true" />,
});

type Panel =
  | { type: "none" }
  | { type: "stories"; ids: string[]; key: number }
  | { type: "list"; key: number }
  | { type: "create" }
  | { type: "edit"; memory: MemoryDTO }
  | { type: "filters" };

interface Props {
  user: ClientUser | null;
  geocoder: { name: string; url: string } | null;
  initialMode: MapMode;
  initialMemoryId?: string;
  initialView: { lat: number; lng: number; zoom: number };
}

export function MapApp({ user, geocoder, initialMode, initialMemoryId, initialView }: Props) {
  const t = useT();
  const router = useRouter();
  const theme = useResolvedTheme();
  const mapRef = useRef<MapHandle>(null);
  const geocodingConfigured = geocoder !== null;

  const [mode, setMode] = useState<MapMode>(user ? initialMode : "explore");
  const [categories, setCategories] = useState<string[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [viewport, setViewport] = useState<{ bbox: string; center: LatLng; zoom: number } | null>(null);
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [stats, setStats] = useState<{ stories: number; authors: number } | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [loadingPoints, setLoadingPoints] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>({ type: "none" });
  const [draft, setDraft] = useState<LatLng | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filterCount = categories.length + (from ? 1 : 0) + (to ? 1 : 0);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((n) => (n === msg ? null : n)), 4000);
  }, []);

  // ---- load markers for the visible area -------------------------------------------
  useEffect(() => {
    if (!viewport) return;
    if (mode === "mine" && !user) return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingPoints(true);
      const params = new URLSearchParams({ mode, bbox: viewport.bbox });
      if (categories.length) params.set("categories", categories.join(","));
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      try {
        const res = await api<{ points: MapPoint[]; stats: { stories: number; authors: number }; truncated: boolean }>(`/api/map/points?${params}`, { signal: ctrl.signal });
        setPoints(res.points);
        setStats(res.stats);
        setTruncated(res.truncated);
        setMapError(null);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setMapError(err instanceof ApiClientError ? t.message(err.message) : t("map.app.loadFailed"));
      } finally {
        if (!ctrl.signal.aborted) setLoadingPoints(false);
      }
    }, 220);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [viewport, mode, categories, from, to, user, reloadKey, t]);

  const refreshPoints = useCallback(() => setReloadKey((k) => k + 1), []);

  // ---- open a memory from ?memory=ID ------------------------------------------------
  useEffect(() => {
    if (!initialMemoryId) return;
    (async () => {
      try {
        const res = await api<{ memory: MemoryDTO }>(`/api/memories/${initialMemoryId}`);
        const m = res.memory;
        if (m.isOwner && m.visibility === "PRIVATE") setMode("mine");
        mapRef.current?.flyTo({ lat: m.latitude, lng: m.longitude }, 13);
        setPanel({ type: "stories", ids: [m.id], key: Date.now() });
      } catch {
        flash(t("map.app.memoryNotFound"));
      }
    })();
    // Runs once for the memory in the URL; a language switch must not reopen it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMemoryId, flash]);

  // ---- actions ------------------------------------------------------------------------
  const startCreate = useCallback(
    (at?: LatLng) => {
      if (!user) {
        router.push("/login?next=/");
        return;
      }
      const p = at ?? mapRef.current?.getCenter() ?? { lat: 0, lng: 0 };
      setDraft(p);
      setPanel({ type: "create" });
    },
    [user, router],
  );

  const onMapClick = useCallback(
    (p: LatLng) => {
      if (panel.type === "create" || panel.type === "edit") {
        setDraft(p);
        return;
      }
      if (panel.type !== "none") {
        setPanel({ type: "none" });
        return;
      }
      setDraft((d) => (d ? null : p));
    },
    [panel.type],
  );

  const onSelect = useCallback((ids: string[]) => {
    setDraft(null);
    setPanel({ type: "stories", ids, key: Date.now() });
  }, []);

  const onPickPlace = useCallback((r: GeoResult) => {
    mapRef.current?.flyTo({ lat: r.lat, lng: r.lon }, zoomForResult(r));
  }, []);

  async function randomStory() {
    try {
      const current = panel.type === "stories" && panel.ids.length === 1 ? panel.ids[0] : undefined;
      const res = await api<{ memory: { id: string; lat: number; lng: number } }>(`/api/memories/random${current ? `?exclude=${current}` : ""}`);
      setMode("explore");
      setDraft(null);
      mapRef.current?.flyTo({ lat: res.memory.lat, lng: res.memory.lng }, 12.5);
      setPanel({ type: "stories", ids: [res.memory.id], key: Date.now() });
    } catch (err) {
      flash(err instanceof ApiClientError && err.status === 404 ? t("map.app.noPublicStories") : t("map.app.randomFailed"));
    }
  }

  function onSaved(m: MemoryDTO, wasCreate: boolean) {
    setDraft(null);
    if (wasCreate && m.visibility === "PRIVATE" && mode === "explore") setMode("mine");
    refreshPoints();
    setPanel({ type: "stories", ids: [m.id], key: Date.now() });
    flash(wasCreate ? (m.visibility === "PUBLIC" ? t("map.app.savedPublic") : t("map.app.savedPrivate")) : t("map.app.changesSaved"));
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/");
    router.refresh();
  }

  const toggleCategory = (id: string) => setCategories((list) => (list.includes(id) ? list.filter((c) => c !== id) : [...list, id]));

  const storiesQuery: StoriesQuery | null = useMemo(() => {
    if (panel.type === "stories") return { mode, ids: panel.ids };
    if (panel.type === "list" && viewport) return { mode, bbox: viewport.bbox, categories, from: from || undefined, to: to || undefined };
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel, mode, panel.type === "list" ? viewport?.bbox : null, categories, from, to]);

  const statsText =
    mode === "mine"
      ? !user
        ? t("map.app.signInForMine")
        : stats
          ? t.plural("map.app.mineInView", stats.stories)
          : t("map.app.loadingMine")
      : stats
        ? t("map.app.storiesInView", { stories: t.plural("map.app.storyCount", stats.stories), authors: t.plural("map.app.storytellerCount", stats.authors) })
        : t("map.app.loadingStories");

  // ---- UI pieces ----------------------------------------------------------------------
  const modeSwitch = (
    <div role="radiogroup" aria-label={t("map.app.modeLabel")} className="grid grid-cols-2 rounded-full bg-surface-2 p-1 text-sm font-medium">
      {(
        [
          { id: "explore", label: t("map.app.explore") },
          { id: "mine", label: t("map.app.mine") },
        ] as const
      ).map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={mode === o.id}
          onClick={() => {
            if (o.id === "mine" && !user) {
              router.push("/login?next=/?mode=mine");
              return;
            }
            setMode(o.id);
            setPanel((p) => (p.type === "stories" ? { type: "none" } : p));
          }}
          className={`h-8 whitespace-nowrap rounded-full px-2 transition ${mode === o.id ? "bg-surface text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );

  const filters = (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t("map.filters.categories")}</legend>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => {
            const on = categories.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleCategory(c.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ${on ? "border-accent bg-accent-soft text-ink" : "border-line text-ink-soft hover:bg-surface-2"}`}
              >
                <span className="size-2 rounded-full" style={{ background: c.color }} aria-hidden />
                {t(`catalog.categories.${c.id}`)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">{t("map.filters.eventDate")}</legend>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-ink-soft">
            {t("map.filters.from")}
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputClass} mt-1 py-1.5 text-sm`} />
          </label>
          <label className="text-xs text-ink-soft">
            {t("map.filters.to")}
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputClass} mt-1 py-1.5 text-sm`} />
          </label>
        </div>
      </fieldset>
      {filterCount > 0 && (
        <button
          type="button"
          onClick={() => {
            setCategories([]);
            setFrom("");
            setTo("");
          }}
          className="text-sm font-medium text-accent hover:underline"
        >
          {t("map.filters.clear")}
        </button>
      )}
    </div>
  );

  const account = user ? (
    <div className="flex items-center gap-1">
      {user.role === "ADMIN" && (
        <Link href="/admin/reports" className="rounded-full px-2 py-1 text-xs font-medium text-ink-soft hover:bg-surface-2">
          {t("nav.moderation")}
        </Link>
      )}
      <Link href="/me" className="flex items-center gap-2 rounded-full p-0.5 pr-0.5 hover:bg-surface-2">
        <span aria-hidden="true"><Avatar name={user.displayName} url={user.avatarUrl} size={32} /></span>
        <span className="sr-only">{t("map.app.yourProfile", { name: user.displayName })}</span>
      </Link>
    </div>
  ) : (
    <ButtonLink href="/login" variant="secondary" size="sm">
      <IconUser className="size-4" /> {t("nav.signIn")}
    </ButtonLink>
  );

  const panelOpen = panel.type !== "none";

  return (
    <div className={`relative h-dvh w-full overflow-clip ${panelOpen ? "panel-open" : ""}`}>
      <a href="/explore" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:shadow-float">
        {t("map.app.skipMap")}
      </a>
      <h1 className="sr-only">{t("map.app.heading")}</h1>

      <MapCanvas
        ref={mapRef}
        theme={theme}
        points={mode === "mine" && !user ? [] : points}
        selectedIds={panel.type === "stories" ? panel.ids : []}
        draft={draft}
        initialView={initialView}
        geocoder={geocoder}
        onMapClick={onMapClick}
        onDraftMove={setDraft}
        onSelect={onSelect}
        onViewportChange={(bbox, center, zoom) => setViewport({ bbox, center, zoom })}
        onError={setMapError}
      />

      {/* ---------- Desktop rail ---------- */}
      <nav aria-label={t("map.app.controls")} className="absolute left-4 top-4 z-20 hidden w-[340px] flex-col gap-4 rounded-3xl border border-line bg-surface/95 p-4 shadow-float backdrop-blur md:flex max-h-[calc(100dvh-2rem)]">
        <div className="flex items-center justify-between">
          <Link href="/about" aria-label={t("map.app.aboutTerramory")} className="shrink-0">
            {/* The admin link makes the row too tight for the word mark. */}
            <Logo withWord={user?.role !== "ADMIN"} />
          </Link>
          <div className="flex items-center gap-0.5">
            <LanguageSwitcher className="[&>button]:px-1.5 [&>button>span[data-code]]:hidden" />
            <ThemeToggle />
            {account}
          </div>
        </div>
        <SearchBox near={viewport?.center} onPick={onPickPlace} />
        {modeSwitch}
        <p className="flex items-center gap-2 text-sm text-ink-soft" aria-live="polite">
          {loadingPoints && <Spinner className="size-3.5 text-muted" />}
          {statsText}
        </p>
        {truncated && <p className="-mt-2 text-xs text-muted">{t("map.app.truncated")}</p>}

        <div className="scroll-quiet -mx-1 min-h-0 overflow-y-auto px-1">
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className="flex w-full items-center justify-between rounded-xl px-1 py-1.5 text-sm font-medium text-ink-soft hover:text-ink"
          >
            <span className="flex items-center gap-2">
              <IconFilter className="size-4" /> {t("map.filters.title")} {filterCount > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px] text-accent-ink">{filterCount}</span>}
            </span>
            <span aria-hidden>{filtersOpen ? "−" : "+"}</span>
          </button>
          {filtersOpen && <div className="pb-2 pt-2">{filters}</div>}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={randomStory}>
            <IconDice className="size-4" /> {t("map.app.random")}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setPanel({ type: "list", key: Date.now() })}>
            <IconList className="size-4" /> {t("map.app.listView")}
          </Button>
        </div>
        <Button size="lg" onClick={() => startCreate()} className="w-full">
          <IconPlus className="size-5" /> {t("map.app.addMemory")}
        </Button>
        <p className="text-center text-xs text-muted">
          {t("map.app.tip")} <Link href="/explore" className="underline hover:text-ink">{t("map.app.browseAll")}</Link>
        </p>
      </nav>

      {/* ---------- Mobile top bar ---------- */}
      <div className="absolute inset-x-3 top-3 z-20 space-y-2 md:hidden">
        <div className="flex items-center gap-2">
          <Link href="/about" aria-label={t("map.app.aboutTerramory")} className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface shadow-float">
            <Logo withWord={false} />
          </Link>
          <SearchBox near={viewport?.center} onPick={onPickPlace} className="min-w-0 flex-1 [&>div:first-child]:shadow-float" />
          <div className="shrink-0 rounded-full border border-line bg-surface shadow-float">
            <LanguageSwitcher className="[&>button]:h-11 [&>button]:w-11 [&>button]:justify-center [&>button]:px-0 [&>button>span[data-code]]:hidden" />
          </div>
          <div className="shrink-0 rounded-full border border-line bg-surface shadow-float">{user ? account : <Link href="/login" aria-label={t("nav.signIn")} className="grid size-11 place-items-center"><IconUser className="size-5" /></Link>}</div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex-1 rounded-full border border-line bg-surface/95 shadow-float backdrop-blur">{modeSwitch}</div>
          <button type="button" onClick={() => setPanel({ type: "filters" })} aria-label={filterCount ? t("map.filters.activeCount", { count: filterCount }) : t("map.filters.title")} className="relative grid size-10 place-items-center rounded-full border border-line bg-surface shadow-float">
            <IconFilter className="size-[18px]" />
            {filterCount > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-accent text-[10px] text-accent-ink">{filterCount}</span>}
          </button>
          <button type="button" onClick={randomStory} aria-label={t("map.app.randomStory")} className="grid size-10 place-items-center rounded-full border border-line bg-surface shadow-float">
            <IconDice className="size-[18px]" />
          </button>
          <button type="button" onClick={() => setPanel({ type: "list", key: Date.now() })} aria-label={t("map.app.listInView")} className="grid size-10 place-items-center rounded-full border border-line bg-surface shadow-float">
            <IconList className="size-[18px]" />
          </button>
        </div>
        <p className="inline-block rounded-full bg-surface/90 px-3 py-1 text-xs text-ink-soft shadow-sm backdrop-blur" aria-live="polite">
          {statsText}
        </p>
      </div>

      {/* ---------- Mobile add button ---------- */}
      {!panelOpen && (
        <button
          type="button"
          onClick={() => startCreate(draft ?? undefined)}
          className="absolute bottom-16 left-1/2 z-20 flex h-14 -translate-x-1/2 items-center gap-2 rounded-full bg-accent px-6 font-medium text-accent-ink shadow-float md:hidden"
        >
          <IconPlus className="size-5" /> {draft ? t("map.app.writeHere") : t("map.app.addMemory")}
        </button>
      )}

      {/* ---------- Draft callout (desktop) ---------- */}
      {draft && panel.type === "none" && (
        <div className="absolute bottom-6 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-surface p-1.5 pl-4 shadow-float animate-rise md:flex">
          <span className="text-sm text-ink-soft">{t("map.app.somethingHappened")}</span>
          <Button size="sm" onClick={() => startCreate(draft)}>
            <IconPlus className="size-4" /> {t("map.app.writeMemory")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
            {t("common.cancel")}
          </Button>
        </div>
      )}

      {/* ---------- Toasts ---------- */}
      <div className="pointer-events-none absolute inset-x-0 top-36 z-40 flex justify-center px-4 md:top-6" aria-live="polite">
        {notice && <p className="pointer-events-auto rounded-full bg-ink px-4 py-2 text-sm text-bg shadow-float animate-rise">{notice}</p>}
      </div>
      {mapError && (
        <div className="absolute bottom-24 left-1/2 z-30 w-[min(92vw,420px)] -translate-x-1/2 md:bottom-6">
          <Alert>{mapError}</Alert>
        </div>
      )}

      {/* ---------- Panels ---------- */}
      {panel.type === "stories" && storiesQuery && (
        <Sheet id={`stories-${panel.key}`} title={panel.ids.length === 1 ? t("map.sheets.story") : t("map.sheets.storiesHere")} subtitle={mode === "mine" ? t("map.sheets.yourMemories") : t("map.sheets.publicStories")} onClose={() => setPanel({ type: "none" })}>
          <StoriesPanelBody
            key={panel.key}
            query={storiesQuery}
            signedIn={Boolean(user)}
            onEdit={(m) => {
              setDraft({ lat: m.latitude, lng: m.longitude });
              setPanel({ type: "edit", memory: m });
            }}
            onLocate={(m) => mapRef.current?.flyTo({ lat: m.latitude, lng: m.longitude }, 14)}
            onDeleted={() => {
              refreshPoints();
              flash(t("map.app.memoryDeleted"));
            }}
            onChanged={refreshPoints}
          />
        </Sheet>
      )}
      {panel.type === "list" && storiesQuery && (
        <Sheet id={`list-${panel.key}`} title={t("map.sheets.inView")} subtitle={t("map.sheets.moveToUpdate")} onClose={() => setPanel({ type: "none" })}>
          <StoriesPanelBody
            query={storiesQuery}
            signedIn={Boolean(user)}
            onEdit={(m) => {
              setDraft({ lat: m.latitude, lng: m.longitude });
              setPanel({ type: "edit", memory: m });
            }}
            onLocate={(m) => mapRef.current?.flyTo({ lat: m.latitude, lng: m.longitude }, 14)}
            onDeleted={refreshPoints}
            onChanged={refreshPoints}
          />
        </Sheet>
      )}
      {panel.type === "create" && draft && (
        <Sheet id="create" title={t("map.sheets.newMemory")} subtitle={t("map.sheets.newMemoryHint")} onClose={() => { setPanel({ type: "none" }); setDraft(null); }}>
          <MemoryForm mode="create" location={draft} geocodingConfigured={geocodingConfigured} onSaved={(m) => onSaved(m, true)} onCancel={() => { setPanel({ type: "none" }); setDraft(null); }} />
        </Sheet>
      )}
      {panel.type === "edit" && draft && (
        <Sheet id={`edit-${panel.memory.id}`} title={t("map.sheets.editMemory")} subtitle={t("map.sheets.editMemoryHint")} onClose={() => { setPanel({ type: "none" }); setDraft(null); }}>
          <MemoryForm mode="edit" initial={panel.memory} location={draft} geocodingConfigured={geocodingConfigured} onSaved={(m) => onSaved(m, false)} onCancel={() => { setPanel({ type: "none" }); setDraft(null); }} />
        </Sheet>
      )}
      {panel.type === "filters" && (
        <Sheet id="filters" title={t("map.filters.title")} onClose={() => setPanel({ type: "none" })}>
          {filters}
          <div className="mt-6 space-y-2 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-ink-soft">{t("map.app.languageAndTheme")}</span>
              <div className="flex items-center gap-1">
                {/* Opens upwards: the sheet body scrolls and would hide a menu below it. */}
                <LanguageSwitcher className="[&>ul]:bottom-full [&>ul]:top-auto [&>ul]:mb-1.5 [&>ul]:mt-0" />
                <ThemeToggle />
              </div>
            </div>
            <Link href="/explore" className="block text-sm text-accent underline">{t("map.app.browseAllList")}</Link>
            {user && (
              <button type="button" onClick={logout} className="text-sm text-ink-soft underline">
                {t("nav.signOut")}
              </button>
            )}
          </div>
        </Sheet>
      )}

      <style>{`@media (min-width: 768px) { .panel-open .maplibregl-ctrl-bottom-right { right: 436px; } }`}</style>
    </div>
  );
}
