import type { NextRequest } from "next/server";
import { pointsQuerySchema } from "@/lib/validation";
import { getCurrentUser } from "@/lib/server/auth";
import { clientIp, json, route, searchParamsObject } from "@/lib/server/http";
import { mapPoints } from "@/lib/server/memories";
import { rateLimit } from "@/lib/server/rate-limit";

/** Marker positions for the visible map area plus story/author counts. */
export const GET = route(async (req: NextRequest) => {
  rateLimit("read", clientIp(req));
  const viewer = await getCurrentUser();
  const q = pointsQuerySchema.parse(searchParamsObject(req));
  return json(await mapPoints(viewer, q));
});
