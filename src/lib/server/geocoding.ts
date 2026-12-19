import "server-only";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/config";
import { msg } from "@/i18n/msg";
import { ApiError } from "./http";

/**
 * Server-side geocoding client (autocomplete, forward and reverse geocoding).
 *
 * The browser only ever talks to our own /api/geocode/* routes; this module
 * calls the external service from the server, so API keys never reach the
 * client, responses can be cached, and errors are mapped to clear messages.
 *
 * Two providers share one normalised result format:
 *  - Geoapify (https://apidocs.geoapify.com/docs/geocoding/) — used when
 *    GEOAPIFY_API_KEY is set. Free plan: 3,000 requests/day.
 *  - Photon (https://photon.komoot.io, OpenStreetMap data) — a public,
 *    keyless service, used as the fallback so that address search works on
 *    a fresh checkout without any account. Fair use only, so results are
 *    cached and our own rate limiter sits in front of it.
 *
 * GEOCODING_PROVIDER can force a choice: "auto" (default), "geoapify",
 * "photon" or "none".
 *
 * Place names come back in the interface language where the provider supports
 * it: Geoapify takes any of our languages; Photon only knows a few (en, de, fr),
 * so it gets lang=en for English and otherwise returns local (OpenStreetMap) names.
 */

const GEOAPIFY_BASE = "https://api.geoapify.com/v1/geocode";
const PHOTON_BASE = "https://photon.komoot.io";
const USER_AGENT = "Terramory/0.1 (university course project)";
const TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 1000;

export interface GeoResult {
  label: string;
  line1: string | null;
  line2: string | null;
  lat: number;
  lon: number;
  city: string | null;
  country: string | null;
  countryCode: string | null;
  type: string | null;
}

export type GeocodingProviderId = "geoapify" | "photon";

export interface GeocodingProviderInfo {
  id: GeocodingProviderId;
  name: string;
  url: string;
}

const PROVIDERS: Record<GeocodingProviderId, GeocodingProviderInfo> = {
  geoapify: { id: "geoapify", name: "Geoapify", url: "https://www.geoapify.com/" },
  photon: { id: "photon", name: "Photon by komoot", url: "https://photon.komoot.io/" },
};

type FetchLike = typeof fetch;

const g = globalThis as unknown as { __geoCache?: Map<string, { at: number; value: GeoResult[] }>; __geoFetch?: FetchLike };
const cache = g.__geoCache ?? (g.__geoCache = new Map());

/** Allows tests to inject a fake fetch. */
export function __setGeocodingFetch(fn: FetchLike | undefined) {
  g.__geoFetch = fn;
  cache.clear();
}

function geoapifyKey() {
  return process.env.GEOAPIFY_API_KEY?.trim() || null;
}

/** The provider used for the next request, or null when geocoding is switched off. */
export function getGeocodingProvider(): GeocodingProviderInfo | null {
  const choice = (process.env.GEOCODING_PROVIDER ?? "auto").trim().toLowerCase();
  if (choice === "none" || choice === "off") return null;
  if (choice === "photon") return PROVIDERS.photon;
  if (choice === "geoapify") return geoapifyKey() ? PROVIDERS.geoapify : null;
  return geoapifyKey() ? PROVIDERS.geoapify : PROVIDERS.photon;
}

export function isGeocodingConfigured() {
  return getGeocodingProvider() !== null;
}

function requireProvider() {
  const provider = getGeocodingProvider();
  if (!provider) {
    throw new ApiError(
      503,
      "GEOCODING_NOT_CONFIGURED",
      msg("errors.geocodingOff"),
    );
  }
  return provider;
}

// ---------------------------------------------------------------- Geoapify

interface GeoapifyResult {
  formatted?: string;
  address_line1?: string;
  address_line2?: string;
  lat?: number;
  lon?: number;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  state?: string;
  country?: string;
  country_code?: string;
  result_type?: string;
}

/** Non-empty trimmed string or null: external data is not trusted to have the documented types. */
function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export function normalizeResult(r: GeoapifyResult): GeoResult | null {
  if (typeof r.lat !== "number" || typeof r.lon !== "number") return null;
  const line1 = str(r.address_line1);
  const line2 = str(r.address_line2);
  const label = str(r.formatted) ?? ([line1, line2].filter(Boolean).join(", ") || null);
  // Geoapify answers some empty areas (e.g. open ocean) with a nameless placeholder.
  if (!label) return null;
  const code = str(r.country_code);
  return {
    label,
    line1: line1 ?? label,
    line2,
    lat: r.lat,
    lon: r.lon,
    city: str(r.city) ?? str(r.town) ?? str(r.village),
    country: str(r.country),
    countryCode: code ? code.toUpperCase() : null,
    type: str(r.result_type),
  };
}

// ------------------------------------------------------------------ Photon

interface PhotonFeature {
  geometry?: { type?: string; coordinates?: [number, number] };
  properties?: {
    name?: string;
    housenumber?: string;
    street?: string;
    locality?: string;
    district?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
    countrycode?: string;
    type?: string;
  };
}

/** Photon "type" values mapped to the Geoapify result types the UI understands. */
const PHOTON_TYPES: Record<string, string> = {
  house: "building",
  street: "street",
  locality: "suburb",
  district: "suburb",
  city: "city",
  county: "county",
  state: "state",
  country: "country",
  other: "amenity",
};

export function normalizePhotonFeature(f: PhotonFeature): GeoResult | null {
  const c = f.geometry?.coordinates;
  if (!Array.isArray(c) || typeof c[0] !== "number" || typeof c[1] !== "number") return null;
  const p = f.properties ?? {};
  const type = p.type ? (PHOTON_TYPES[p.type] ?? "amenity") : null;
  const streetLine = [p.street, p.housenumber].filter(Boolean).join(" ") || null;
  const line1 = p.name ?? streetLine ?? p.city ?? p.state ?? p.country ?? null;
  const city = p.city ?? (p.type === "city" ? (p.name ?? null) : null);
  const rest = [p.name ? streetLine : null, city, p.type === "state" ? null : p.state, p.country]
    .filter((part): part is string => Boolean(part) && part !== line1);
  const line2 = [...new Set(rest)].join(", ") || null;
  return {
    label: [line1, line2].filter(Boolean).join(", "),
    line1,
    line2,
    lat: c[1],
    lon: c[0],
    city,
    country: p.country ?? null,
    countryCode: p.countrycode ? p.countrycode.toUpperCase() : null,
    type,
  };
}

// ------------------------------------------------------------ HTTP + cache

type Endpoint = "autocomplete" | "search" | "reverse";

interface Query {
  text?: string;
  lat?: number;
  lon?: number;
  biasLat?: number;
  biasLon?: number;
  limit: number;
  lang: Locale;
}

function buildRequest(provider: GeocodingProviderId, endpoint: Endpoint, q: Query) {
  if (provider === "geoapify") {
    const qs = new URLSearchParams({ format: "json", lang: q.lang, limit: String(q.limit) });
    if (endpoint === "reverse") {
      qs.set("lat", q.lat!.toFixed(6));
      qs.set("lon", q.lon!.toFixed(6));
    } else {
      qs.set("text", q.text!);
      if (q.biasLat !== undefined && q.biasLon !== undefined) qs.set("bias", `proximity:${q.biasLon},${q.biasLat}`);
    }
    const cacheKey = `geoapify:${endpoint}?${qs}`;
    qs.set("apiKey", geoapifyKey()!);
    return { cacheKey, url: `${GEOAPIFY_BASE}/${endpoint}?${qs}` };
  }

  const qs = new URLSearchParams({ limit: String(q.limit) });
  // Photon has no Latvian or Russian; without lang it answers with local names.
  if (q.lang === "en") qs.set("lang", "en");
  if (endpoint === "reverse") {
    qs.set("lat", q.lat!.toFixed(6));
    qs.set("lon", q.lon!.toFixed(6));
  } else {
    qs.set("q", q.text!);
    if (q.biasLat !== undefined && q.biasLon !== undefined) {
      qs.set("lat", q.biasLat.toFixed(4));
      qs.set("lon", q.biasLon.toFixed(4));
    }
  }
  const base = process.env.PHOTON_URL?.trim().replace(/\/+$/, "") || PHOTON_BASE;
  return { cacheKey: `photon:${endpoint}?${qs}`, url: `${base}/${endpoint === "reverse" ? "reverse" : "api"}?${qs}` };
}

async function call(endpoint: Endpoint, q: Query): Promise<GeoResult[]> {
  const provider = requireProvider();
  const { cacheKey, url } = buildRequest(provider.id, endpoint, q);
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const doFetch = g.__geoFetch ?? fetch;
  let res: Response;
  try {
    res = await doFetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    });
  } catch {
    throw new ApiError(502, "GEOCODING_UNAVAILABLE", msg("errors.geocodingNotResponding"));
  }

  if (res.status === 429) {
    throw new ApiError(503, "GEOCODING_RATE_LIMITED", msg("errors.geocodingBusy"), undefined, {
      "Retry-After": "60",
    });
  }
  if (res.status === 401 || res.status === 403) {
    console.error("[geocoding] %s rejected the request (status %d)", provider.name, res.status);
    throw new ApiError(503, "GEOCODING_AUTH_FAILED", msg("errors.geocodingAuthFailed"));
  }
  if (res.status === 400) return [];
  if (!res.ok) {
    throw new ApiError(502, "GEOCODING_UNAVAILABLE", msg("errors.geocodingError"));
  }

  let body: { results?: GeoapifyResult[]; features?: PhotonFeature[] };
  try {
    body = await res.json();
  } catch {
    throw new ApiError(502, "GEOCODING_UNAVAILABLE", msg("errors.geocodingBadResponse"));
  }
  const normalized =
    provider.id === "geoapify" ? (body.results ?? []).map(normalizeResult) : (body.features ?? []).map(normalizePhotonFeature);
  // OpenStreetMap often has several objects for one place (a node and a building): show each label once.
  const seen = new Set<string>();
  const value = normalized.filter((r): r is GeoResult => {
    if (!r || seen.has(r.label)) return false;
    seen.add(r.label);
    return true;
  });

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(cacheKey, { at: Date.now(), value });
  return value;
}

// ------------------------------------------------------------- Public API

/** Autocomplete suggestions for the search box, biased towards the map centre if given. */
export function autocomplete(text: string, opts: { lat?: number; lon?: number; limit?: number; lang?: Locale } = {}) {
  return call("autocomplete", { text, biasLat: opts.lat, biasLon: opts.lon, limit: opts.limit ?? 6, lang: opts.lang ?? DEFAULT_LOCALE });
}

/** Address → coordinates. Returns the best match or null. */
export async function forwardGeocode(text: string, lang: Locale = DEFAULT_LOCALE) {
  const results = await call("search", { text, limit: 1, lang });
  return results[0] ?? null;
}

/** A reverse-geocoding answer further away than this describes a different place. */
const REVERSE_MAX_DISTANCE_KM = 25;

function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Coordinates → address. Returns null if nothing is found near the point. */
export async function reverseGeocode(lat: number, lon: number, lang: Locale = DEFAULT_LOCALE) {
  const results = await call("reverse", { lat, lon, limit: 1, lang });
  const best = results[0];
  if (!best || distanceKm(lat, lon, best.lat, best.lon) > REVERSE_MAX_DISTANCE_KM) return null;
  return best;
}

/** Like reverseGeocode, but never throws: used to enrich memories when possible. */
export async function tryReverseGeocode(lat: number, lon: number, lang: Locale = DEFAULT_LOCALE) {
  if (!isGeocodingConfigured()) return null;
  try {
    return await reverseGeocode(lat, lon, lang);
  } catch (err) {
    console.warn("[geocoding] reverse lookup failed:", err instanceof Error ? err.message : err);
    return null;
  }
}
