import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";
import { listReports, requireAdmin } from "@/lib/server/moderation";

export const GET = route(async (req: NextRequest) => {
  const user = await requireUser();
  requireAdmin(user);
  const s = req.nextUrl.searchParams.get("status");
  const status = s === "DISMISSED" || s === "ACTIONED" ? s : "OPEN";
  return json({ reports: await listReports(status) });
});
