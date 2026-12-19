"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { AttributionControl, GeolocateControl, Map as MapLibreMap, Marker, NavigationControl, type GeoJSONSource, type MapMouseEvent } from "maplibre-gl";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { useT } from "@/i18n/client";
import type { MapPoint } from "@/lib/types";
import { categoryColorExpression, customizeBaseStyle, ensureWorker, geocoderAttribution, localizeLabels, STYLE_URLS, themeColors } from "./style";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MapHandle {
  flyTo: (p: LatLng, zoom?: number) => void;
  fitBounds: (b: [[number, number], [number, number]]) => void;
  getCenter: () => LatLng;
  getZoom: () => number;
}

interface Props {
  ref?: Ref<MapHandle>;
  theme: "light" | "dark";
  points: MapPoint[];
  selectedIds: string[];
  draft: LatLng | null;
  initialView: { lat: number; lng: number; zoom: number };
  geocoder: { name: string; url: string } | null;
  onMapClick: (p: LatLng) => void;
  onDraftMove: (p: LatLng) => void;
  onSelect: (ids: string[], at: LatLng) => void;
  onViewportChange: (bbox: string, center: LatLng, zoom: number) => void;
  onError?: (message: string) => void;
}

const SOURCE = "memories";

function toGeoJSON(points: MapPoint[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points.map((p) => ({
      type: "Feature",
      id: p.id,
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: { id: p.id, category: p.category },
    })),
  };
}

export function MapCanvas(props: Props) {
  const { ref, theme, points, selectedIds, draft, initialView } = props;
  const t = useT();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const latest = useRef({ props, points, selectedIds, t });
  const themeRef = useRef(theme);
  useEffect(() => {
    latest.current = { props, points, selectedIds, t };
  });

  useImperativeHandle(ref, () => ({
    flyTo: (p, zoom) => mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: zoom ?? Math.max(mapRef.current.getZoom(), 12), speed: 1.4, essential: true }),
    fitBounds: (b) => mapRef.current?.fitBounds(b, { padding: 60, maxZoom: 14 }),
    getCenter: () => {
      const c = mapRef.current?.getCenter();
      return c ? { lat: c.lat, lng: c.lng } : { lat: 0, lng: 0 };
    },
    getZoom: () => mapRef.current?.getZoom() ?? 2,
  }));

  // Create the map once.
  useEffect(() => {
    if (!container.current) return;
    ensureWorker();
    const map = new MapLibreMap({
      container: container.current,
      style: STYLE_URLS[themeRef.current],
      center: [initialView.lng, initialView.lat],
      zoom: initialView.zoom,
      attributionControl: false,
      maxPitch: 0,
      dragRotate: false,
      renderWorldCopies: true,
    });
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.addControl(new AttributionControl({ compact: true, customAttribution: geocoderAttribution(latest.current.props.geocoder, (name) => latest.current.t("map.canvas.searchAttribution", { name })) }), "bottom-right");
    map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
    map.addControl(new GeolocateControl({ positionOptions: { enableHighAccuracy: false }, fitBoundsOptions: { maxZoom: 13 } }), "bottom-right");

    const canvas = map.getCanvas();
    canvas.setAttribute("role", "region");

    map.on("style.load", () => {
      customizeBaseStyle(map, themeRef.current);
      localizeLabels(map, latest.current.t.locale, true);
      addMemoryLayers(map, themeRef.current);
      (map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(toGeoJSON(latest.current.points));
      updateSelection(map, latest.current.selectedIds);
    });

    const emitViewport = () => {
      const b = map.getBounds();
      const c = map.getCenter();
      latest.current.props.onViewportChange(
        `${b.getWest().toFixed(5)},${b.getSouth().toFixed(5)},${b.getEast().toFixed(5)},${b.getNorth().toFixed(5)}`,
        { lat: c.lat, lng: c.lng },
        map.getZoom(),
      );
    };
    map.on("load", emitViewport);
    map.on("moveend", emitViewport);

    map.on("click", async (e: MapMouseEvent) => {
      const pad = 8;
      const box: [[number, number], [number, number]] = [
        [e.point.x - pad, e.point.y - pad],
        [e.point.x + pad, e.point.y + pad],
      ];
      const clusters = map.getLayer("clusters") ? map.queryRenderedFeatures(box, { layers: ["clusters"] }) : [];
      if (clusters.length) {
        const f = clusters[0];
        const src = map.getSource(SOURCE) as GeoJSONSource;
        const count = Number(f.properties?.point_count ?? 0);
        try {
          const leaves = await src.getClusterLeaves(Number(f.properties?.cluster_id), Math.min(count, 200), 0);
          const ids = leaves.map((l) => String(l.properties?.id));
          const [lng, lat] = (f.geometry as GeoJSON.Point).coordinates;
          latest.current.props.onSelect(ids, { lat, lng });
        } catch {
          /* cluster vanished during zoom */
        }
        return;
      }
      const pts = map.getLayer("points") ? map.queryRenderedFeatures(box, { layers: ["points"] }) : [];
      if (pts.length) {
        const ids = [...new Set(pts.map((p) => String(p.properties?.id)))];
        const [lng, lat] = (pts[0].geometry as GeoJSON.Point).coordinates;
        latest.current.props.onSelect(ids, { lat, lng });
        return;
      }
      latest.current.props.onMapClick({ lat: e.lngLat.lat, lng: e.lngLat.wrap().lng });
    });

    for (const layer of ["clusters", "points"]) {
      map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
    }
    map.on("error", (e) => {
      const msg = String((e as unknown as { error?: { message?: string } }).error?.message ?? "");
      if (/Failed to fetch|NetworkError|style/i.test(msg)) latest.current.props.onError?.(latest.current.t("map.canvas.tilesFailed"));
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Theme switch → swap base style (our layers are re-added on style.load).
  useEffect(() => {
    if (themeRef.current === theme) return;
    themeRef.current = theme;
    mapRef.current?.setStyle(STYLE_URLS[theme], { diff: false });
  }, [theme]);

  // Language switch: map labels and the canvas description follow the interface language.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().setAttribute("aria-label", t("map.canvas.label"));
    markerRef.current?.getElement().setAttribute("aria-label", t("map.canvas.draftPin"));
    if (map.isStyleLoaded()) localizeLabels(map, t.locale);
  }, [t]);

  useEffect(() => {
    const src = mapRef.current?.getSource(SOURCE) as GeoJSONSource | undefined;
    src?.setData(toGeoJSON(points));
  }, [points]);

  useEffect(() => {
    if (mapRef.current) updateSelection(mapRef.current, selectedIds);
  }, [selectedIds]);

  // Draft pin for a new memory.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!draft) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const el = document.createElement("div");
      el.className = "terramory-draft-pin";
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", latest.current.t("map.canvas.draftPin"));
      el.innerHTML = `<span class="ring"></span><svg viewBox="0 0 32 40" width="34" height="42" aria-hidden="true"><path d="M16 39s-13-11-13-21a13 13 0 0 1 26 0c0 10-13 21-13 21Z" fill="var(--accent)" stroke="var(--surface)" stroke-width="2.5"/><circle cx="16" cy="17" r="5" fill="var(--surface)"/></svg>`;
      markerRef.current = new Marker({ element: el, draggable: true, anchor: "bottom" })
        .setLngLat([draft.lng, draft.lat])
        .addTo(map);
      markerRef.current.on("dragend", () => {
        const ll = markerRef.current!.getLngLat().wrap();
        latest.current.props.onDraftMove({ lat: ll.lat, lng: ll.lng });
      });
    } else {
      markerRef.current.setLngLat([draft.lng, draft.lat]);
    }
  }, [draft]);

  return (
    <>
      {/* Inline style: maplibre-gl.css (unlayered) would otherwise override Tailwind's layered utilities. */}
      <div ref={container} style={{ position: "absolute", inset: 0 }} />
      <style>{`
        .terramory-draft-pin { position: relative; cursor: grab; filter: drop-shadow(0 6px 10px rgb(0 0 0 / .25)); }
        .terramory-draft-pin .ring { position: absolute; left: 50%; bottom: -6px; width: 22px; height: 22px; margin-left: -11px; border-radius: 9999px; background: var(--accent); opacity: .5; animation: pulse-ring 1.8s ease-out infinite; }
      `}</style>
    </>
  );
}

function addMemoryLayers(map: MapLibreMap, theme: "light" | "dark") {
  if (map.getSource(SOURCE)) return;
  const c = themeColors(theme);
  map.addSource(SOURCE, {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
    cluster: true,
    clusterRadius: 46,
    clusterMaxZoom: 15,
    promoteId: "id",
  });
  map.addLayer({
    id: "clusters",
    type: "circle",
    source: SOURCE,
    filter: ["has", "point_count"],
    paint: {
      "circle-color": c.accent,
      "circle-opacity": 0.9,
      "circle-radius": ["step", ["get", "point_count"], 15, 10, 19, 50, 24, 200, 30],
      "circle-stroke-width": 3,
      "circle-stroke-color": c.surface,
      "circle-stroke-opacity": 0.9,
    },
  });
  map.addLayer({
    id: "cluster-count",
    type: "symbol",
    source: SOURCE,
    filter: ["has", "point_count"],
    layout: {
      "text-field": ["get", "point_count_abbreviated"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 12.5,
      "text-allow-overlap": true,
    },
    paint: { "text-color": c.accentInk },
  });
  map.addLayer({
    id: "points-halo",
    type: "circle",
    source: SOURCE,
    filter: ["!", ["has", "point_count"]],
    paint: { "circle-color": categoryColorExpression, "circle-radius": 12, "circle-opacity": 0.22 },
  });
  map.addLayer({
    id: "points",
    type: "circle",
    source: SOURCE,
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": categoryColorExpression,
      "circle-radius": 7,
      "circle-stroke-width": 2.5,
      "circle-stroke-color": c.surface,
    },
  });
  map.addLayer({
    id: "points-selected",
    type: "circle",
    source: SOURCE,
    filter: ["in", ["get", "id"], ["literal", []]],
    paint: {
      "circle-color": "rgba(0,0,0,0)",
      "circle-radius": 13,
      "circle-stroke-width": 3,
      "circle-stroke-color": c.ink,
    },
  });
}

function updateSelection(map: MapLibreMap, ids: string[]) {
  if (map.getLayer("points-selected")) {
    map.setFilter("points-selected", ["all", ["!", ["has", "point_count"]], ["in", ["get", "id"], ["literal", ids]]]);
  }
}
