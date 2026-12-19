import type { NextRequest } from "next/server";
import { reactionSchema } from "@/lib/validation";
import { requireUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { removeReaction, setReaction } from "@/lib/server/memories";
import { rateLimit } from "@/lib/server/rate-limit";

type Ctx = RouteContext<"/api/memories/[id]/reaction">;

/** Set or change the viewer's reaction. */
export const PUT = route(async (req: NextRequest, ctx: Ctx) => {
  const user = await requireUser();
  rateLimit("write", user.id);
  const { id } = await ctx.params;
  const { type } = await readJson(req, reactionSchema);
  return json({ reactions: await setReaction(id, user, type) });
});

/** Remove the viewer's reaction. */
export const DELETE = route(async (_req: NextRequest, ctx: Ctx) => {
  const user = await requireUser();
  rateLimit("write", user.id);
  const { id } = await ctx.params;
  return json({ reactions: await removeReaction(id, user) });
});
