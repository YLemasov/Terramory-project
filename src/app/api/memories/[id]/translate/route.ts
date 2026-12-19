import type { NextRequest } from "next/server";
import { z } from "zod";
import { LOCALES } from "@/i18n/config";
import { localeFromRequest } from "@/i18n/server";
import { getCurrentUser } from "@/lib/server/auth";
import { clientIp, json, route, searchParamsObject } from "@/lib/server/http";
import { getMemoryOrThrow } from "@/lib/server/memories";
import { rateLimit } from "@/lib/server/rate-limit";
import { translateMemory } from "@/lib/server/translation";

type Ctx = RouteContext<"/api/memories/[id]/translate">;

const querySchema = z.object({ to: z.enum(LOCALES).optional() });

/**
 * Machine translation of a story into the interface language (or ?to=en|lv|ru).
 * Anyone who can see the memory can translate it; results are cached in the database.
 */
export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  const viewer = await getCurrentUser();
  rateLimit("translate", viewer?.id ?? clientIp(req));
  const { id } = await ctx.params;
  const { to } = querySchema.parse(searchParamsObject(req));
  const memory = await getMemoryOrThrow(id, viewer);
  const translation = await translateMemory(memory, to ?? localeFromRequest(req));
  return json({ translation });
});
