import type { NextRequest } from "next/server";
import { reportSchema } from "@/lib/validation";
import { requireUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { reportMemory } from "@/lib/server/memories";
import { rateLimit } from "@/lib/server/rate-limit";

export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/memories/[id]/report">) => {
  const user = await requireUser();
  rateLimit("report", user.id);
  const { id } = await ctx.params;
  const { reason, details } = await readJson(req, reportSchema);
  return json(await reportMemory(id, user, reason, details), { status: 201 });
});
