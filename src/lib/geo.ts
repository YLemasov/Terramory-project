/** Geographic helpers shared by client and server. */

export interface BBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** Size (degrees of latitude) of the grid used for approximate locations (~2.2 km). */
export const APPROX_GRID_DEG = 0.02;

/**
 * Turns an exact coordinate into an approximate one by snapping it to the
 * centre of a grid cell. Snapping (instead of random jitter) is deterministic,
 * so repeated edits cannot be averaged to recover the true point, and many
 * stories in the same neighbourhood collapse onto the same public point.
 */
export function approximateLocation(lat: number, lng: number): { lat: number; lng: number } {
  const latStep = APPROX_GRID_DEG;
  const snappedLat = Math.floor(lat / latStep) * latStep + latStep / 2;
  // Keep cells roughly square on the ground by widening longitude steps near the poles.
  const cos = Math.max(Math.cos((snappedLat * Math.PI) / 180), 0.1);
  const lngStep = APPROX_GRID_DEG / cos;
  const snappedLng = Math.floor((lng + 180) / lngStep) * lngStep - 180 + lngStep / 2;
  return {
    lat: clamp(round6(snappedLat), -89.999999, 89.999999),
    lng: round6(normalizeLng(snappedLng)),
  };
}

export function publicPosition(lat: number, lng: number, precision: "EXACT" | "APPROXIMATE") {
  return precision === "APPROXIMATE" ? approximateLocation(lat, lng) : { lat: round6(lat), lng: round6(lng) };
}

export function round6(n: number) {
  return Math.round(n * 1e6) / 1e6;
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(Math.max(n, min), max);
}

export function normalizeLng(lng: number) {
  let l = ((((lng + 180) % 360) + 360) % 360) - 180;
  if (l === -180 && lng > 0) l = 180;
  return l;
}

/** Parses "west,south,east,north". Returns null when malformed. */
export function parseBBox(raw: string | null | undefined): BBox | null {
  if (!raw) return null;
  const parts = raw.split(",").map((p) => Number(p.trim()));
  if (parts.length !== 4 || parts.some((p) => !Number.isFinite(p))) return null;
  let [west, south, east, north] = parts;
  south = clamp(south, -90, 90);
  north = clamp(north, -90, 90);
  if (south > north) return null;
  // A viewport wider than the world simply means "all longitudes".
  if (east - west >= 360) {
    west = -180;
    east = 180;
  } else {
    west = normalizeLng(west);
    east = normalizeLng(east);
  }
  return { west, south, east, north };
}

/** True when the box crosses the antimeridian (west > east after normalisation). */
export function crossesAntimeridian(b: BBox) {
  return b.west > b.east;
}

export function formatCoords(lat: number, lng: number) {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lng).toFixed(4)}° ${ew}`;
}
