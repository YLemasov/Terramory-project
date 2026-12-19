import type { NextRequest } from "next/server";
import { msg } from "@/i18n/msg";
import { localeFromRequest } from "@/i18n/server";
import { geocodeSearchSchema } from "@/lib/validation";
import { getCurrentUser } from "@/lib/server/auth";
import { forwardGeocode } from "@/lib/server/geocoding";
import { ApiError, clientIp, json, route, searchParamsObject } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";

/** Address → coordinates. */
export const GET = route(async (req: NextRequest) => {
  const viewer = await getCurrentUser();
  rateLimit("geocode", viewer?.id ?? clientIp(req));
  const { q } = geocodeSearchSchema.parse(searchParamsObject(req));
  const result = await forwardGeocode(q, localeFromRequest(req));
  if (!result) throw new ApiError(404, "NO_RESULTS", msg("errors.noPlaceFound", { query: q }));
  return json({ result });
});
