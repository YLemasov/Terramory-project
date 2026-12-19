import type { NextRequest } from "next/server";
import { reportActionSchema } from "@/lib/validation";
import { requireUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { requireAdmin, resolveReport } from "@/lib/server/moderation";

export const PATCH = route(async (req: NextRequest, ctx: RouteContext<"/api/admin/reports/[id]">) => {
  const user = await requireUser();
  requireAdmin(user);
  const { id } = await ctx.params;
  const { action } = await readJson(req, reportActionSchema);
  return json(await resolveReport(id, action));
});
