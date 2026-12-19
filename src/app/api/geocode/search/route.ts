import type { NextRequest } from "next/server";
import { localeFromRequest } from "@/i18n/server";
import { geocodeSearchSchema } from "@/lib/validation";
import { getCurrentUser } from "@/lib/server/auth";
import { autocomplete, getGeocodingProvider } from "@/lib/server/geocoding";
import { clientIp, json, route, searchParamsObject } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";

/** Address / place suggestions, proxied to the configured geocoding service (Geoapify or Photon). */
export const GET = route(async (req: NextRequest) => {
  const viewer = await getCurrentUser();
  rateLimit("geocode", viewer?.id ?? clientIp(req));
  const { q, lat, lon, limit } = geocodeSearchSchema.parse(searchParamsObject(req));
  const results = await autocomplete(q, { lat, lon, limit, lang: localeFromRequest(req) });
  const provider = getGeocodingProvider();
  return json({ results, provider: provider && { name: provider.name, url: provider.url } });
});
