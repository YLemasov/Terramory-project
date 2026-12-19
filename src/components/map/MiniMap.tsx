"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { AttributionControl, Map as MapLibreMap, Marker, NavigationControl } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import { useResolvedTheme } from "@/components/ui/theme";
import { customizeBaseStyle, ensureWorker, localizeLabels, STYLE_URLS, themeColors } from "./style";

/**
 * Small map used on story pages (read-only) and the edit page (draggable pin).
 * Approximate locations are drawn as a soft circle instead of a precise pin.
 */
export function MiniMap({
  lat,
  lng,
  zoom = 13,
  approximate = false,
  draggable = false,
  onMove,
  className = "h-64",
  label,
}: {
  lat: number;
  lng: number;
  zoom?: number;
  approximate?: boolean;
  draggable?: boolean;
  onMove?: (p: { lat: number; lng: number }) => void;
  className?: string;
  label?: string;
}) {
  const t = useT();
  const theme = useResolvedTheme();
  const localeRef = useRef(t.locale);
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onMoveRef.current = onMove;
    localeRef.current = t.locale;
  });

  useEffect(() => {
    if (!el.current) return;
    ensureWorker();
    const map = new MapLibreMap({
      container: el.current,
      style: STYLE_URLS[theme],
      center: [lng, lat],
      zoom: approximate ? Math.min(zoom, 12) : zoom,
      attributionControl: false,
      interactive: true,
      cooperativeGestures: !draggable,
      dragRotate: false,
    });
    mapRef.current = map;
    map.addControl(new AttributionControl({ compact: true }), "bottom-right");
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("style.load", () => {
      customizeBaseStyle(map, theme);
      localizeLabels(map, localeRef.current, true);
      if (approximate) {
        const c = themeColors(theme);
        map.addSource("area", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [lng, lat] } } });
        map.addLayer({
          id: "area",
          type: "circle",
          source: "area",
          paint: {
            "circle-color": c.accent,
            "circle-opacity": 0.18,
            "circle-stroke-color": c.accent,
            "circle-stroke-width": 1.5,
            // ~1.5 km radius expressed in pixels at each zoom level
            "circle-radius": ["interpolate", ["exponential", 2], ["zoom"], 8, 4, 12, 64, 16, 1024],
          },
        });
      }
    });
    if (!approximate) {
      const pin = document.createElement("div");
      pin.innerHTML = `<svg viewBox="0 0 32 40" width="30" height="38" aria-hidden="true"><path d="M16 39s-13-11-13-21a13 13 0 0 1 26 0c0 10-13 21-13 21Z" fill="var(--accent)" stroke="var(--surface)" stroke-width="2.5"/><circle cx="16" cy="17" r="5" fill="var(--surface)"/></svg>`;
      pin.style.cursor = draggable ? "grab" : "default";
      markerRef.current = new Marker({ element: pin, anchor: "bottom", draggable }).setLngLat([lng, lat]).addTo(map);
      if (draggable) {
        markerRef.current.on("dragend", () => {
          const ll = markerRef.current!.getLngLat().wrap();
          onMoveRef.current?.({ lat: ll.lat, lng: ll.lng });
        });
        map.on("click", (e) => {
          markerRef.current?.setLngLat(e.lngLat);
          const ll = e.lngLat.wrap();
          onMoveRef.current?.({ lat: ll.lat, lng: ll.lng });
        });
      }
    }
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Re-create when the theme changes; position changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, approximate, draggable]);

  useEffect(() => {
    markerRef.current?.setLngLat([lng, lat]);
  }, [lat, lng]);

  // Canvas description and map labels follow the interface language (also after a theme re-creation).
  const description = label ?? t("map.miniMap.label");
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().setAttribute("aria-label", description);
    if (map.isStyleLoaded()) localizeLabels(map, t.locale);
  }, [description, t, theme, approximate, draggable]);

  return <div ref={el} className={`relative overflow-hidden rounded-2xl border border-line ${className}`} />;
}
