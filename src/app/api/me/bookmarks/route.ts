import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";
import { listBookmarks } from "@/lib/server/memories";

export const GET = route(async (req: NextRequest) => {
  const user = await requireUser();
  const page = Math.max(1, Math.min(1000, Number(req.nextUrl.searchParams.get("page")) || 1));
  return json(await listBookmarks(user, page));
});
