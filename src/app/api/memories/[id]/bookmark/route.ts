import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";
import { setBookmark } from "@/lib/server/memories";
import { rateLimit } from "@/lib/server/rate-limit";

type Ctx = RouteContext<"/api/memories/[id]/bookmark">;

export const PUT = route(async (_req: NextRequest, ctx: Ctx) => {
  const user = await requireUser();
  rateLimit("write", user.id);
  const { id } = await ctx.params;
  return json(await setBookmark(id, user, true));
});

export const DELETE = route(async (_req: NextRequest, ctx: Ctx) => {
  const user = await requireUser();
  rateLimit("write", user.id);
  const { id } = await ctx.params;
  return json(await setBookmark(id, user, false));
});
