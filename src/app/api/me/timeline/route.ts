import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";
import { timeline } from "@/lib/server/memories";

export const GET = route(async (req: NextRequest) => {
  const user = await requireUser();
  const v = req.nextUrl.searchParams.get("visibility");
  return json({ items: await timeline(user, v === "PUBLIC" || v === "PRIVATE" ? v : undefined) });
});
