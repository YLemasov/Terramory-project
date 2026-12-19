"use client";

import { setWorkerUrl, type Map as MapLibreMap } from "maplibre-gl";
import type { Locale } from "@/i18n/config";
import { CATEGORIES } from "@/lib/constants";

export const STYLE_URLS = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

/** Attribution HTML for the geocoding service in use (the name and URL come from our own server). */
export function geocoderAttribution(geocoder: { name: string; url: string } | null, label: (name: string) => string) {
  if (!geocoder) return undefined;
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
  return `<a href="${esc(geocoder.url)}" target="_blank" rel="noopener">${esc(label(geocoder.name))}</a>`;
}

let workerConfigured = false;
/** Loads the MapLibre worker from our own origin (see scripts/copy-map-worker.mjs). */
export function ensureWorker() {
  if (workerConfigured) return;
  setWorkerUrl("/vendor/maplibre-gl-worker.mjs");
  workerConfigured = true;
}

const palette = {
  light: { background: "#efe9de", water: "#c3d3d6", park: "#e1e5d3", building: "#e6dfd2", residential: "#ebe5d9", wood: "#dde2d2" },
  dark: { background: "#16181b", water: "#1f2b33", park: "#1b231d", building: "#22252a", residential: "#1a1c20", wood: "#1b231d" },
};

/**
 * Gives the base map Terramory's own look and removes commercial points of
 * interest (shops, restaurants, …) so the user's stories are the only "places".
 */
export function customizeBaseStyle(map: MapLibreMap, theme: "light" | "dark") {
  const style = map.getStyle();
  for (const layer of style.layers ?? []) {
    const sourceLayer = (layer as { "source-layer"?: string })["source-layer"];
    if (sourceLayer === "poi" || /poi|aerodrome_label|airport/i.test(layer.id)) {
      map.removeLayer(layer.id);
    }
  }
  const p = palette[theme];
  const set = (id: string, prop: string, value: string) => {
    if (map.getLayer(id)) {
      try {
        (map.setPaintProperty as (l: string, p: string, v: unknown) => void).call(map, id, prop, value);
      } catch {
        /* layer type mismatch: ignore */
      }
    }
  };
  set("background", "background-color", p.background);
  set("water", "fill-color", p.water);
  set("park", "fill-color", p.park);
  set("landuse_park", "fill-color", p.park);
  set("building", "fill-color", p.building);
  set("landuse_residential", "fill-color", p.residential);
  set("landcover_wood", "fill-color", p.wood);
}

/** Original text-field of each base-map label layer, recorded once per loaded style. */
const originalLabels = new WeakMap<MapLibreMap, Map<string, unknown>>();

/**
 * Shows place names in the interface language where OpenStreetMap has them
 * (name:lv, name:ru), falling back to the style's own expression (Latin name,
 * plus the local script). English keeps the style's behaviour. Only symbol
 * layers whose text-field reads a name are touched (road shields use "ref").
 * Call after every "style.load" (theme switches reload the style) and again
 * when the language changes.
 */
export function localizeLabels(map: MapLibreMap, locale: Locale, fresh = false) {
  let originals = originalLabels.get(map);
  if (!originals || fresh) {
    originals = new Map();
    for (const layer of map.getStyle().layers ?? []) {
      if (layer.type !== "symbol" || layer.source === "memories") continue;
      const field = layer.layout?.["text-field"];
      if (field === undefined || !/"name|\{name/.test(JSON.stringify(field))) continue;
      originals.set(layer.id, field);
    }
    originalLabels.set(map, originals);
  }
  for (const [id, original] of originals) {
    if (!map.getLayer(id)) continue;
    // Old-style "{name}" strings cannot be nested inside an expression: leave them alone.
    if (locale !== "en" && typeof original === "string") continue;
    const value = locale === "en" ? original : ["coalesce", ["get", `name:${locale}`], original];
    try {
      (map.setLayoutProperty as (l: string, p: string, v: unknown) => void).call(map, id, "text-field", value);
    } catch {
      /* unexpected style: keep the original labels */
    }
  }
}

/** MapLibre expression: category id → colour. */
export const categoryColorExpression = [
  "match",
  ["get", "category"],
  ...CATEGORIES.flatMap((c) => [c.id, c.color]),
  "#8C8577",
] as unknown as string;

export function themeColors(theme: "light" | "dark") {
  return theme === "dark"
    ? { accent: "#e68a64", accentInk: "#1b120d", surface: "#191b1e", ink: "#f2eee7" }
    : { accent: "#a8432a", accentInk: "#ffffff", surface: "#fffdf8", ink: "#1d1b18" };
}
