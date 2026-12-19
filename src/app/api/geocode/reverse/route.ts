import type { NextRequest } from "next/server";
import { msg } from "@/i18n/msg";
import { localeFromRequest } from "@/i18n/server";
import { reverseGeocodeSchema } from "@/lib/validation";
import { getCurrentUser } from "@/lib/server/auth";
import { reverseGeocode } from "@/lib/server/geocoding";
import { ApiError, clientIp, json, route, searchParamsObject } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";

/** Coordinates → address. */
export const GET = route(async (req: NextRequest) => {
  const viewer = await getCurrentUser();
  rateLimit("geocode", viewer?.id ?? clientIp(req));
  const { lat, lon } = reverseGeocodeSchema.parse(searchParamsObject(req));
  const result = await reverseGeocode(lat, lon, localeFromRequest(req));
  if (!result) throw new ApiError(404, "NO_RESULTS", msg("errors.noAddressFound"));
  return json({ result });
});
