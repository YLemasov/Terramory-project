import type { NextRequest } from "next/server";
import { clientIp, json, notFound, route } from "@/lib/server/http";
import { randomPublicMemory } from "@/lib/server/memories";
import { rateLimit } from "@/lib/server/rate-limit";

export const GET = route(async (req: NextRequest) => {
  rateLimit("read", clientIp(req));
  const exclude = req.nextUrl.searchParams.get("exclude") ?? undefined;
  const memory = await randomPublicMemory(exclude);
  if (!memory) throw notFound("memory");
  return json({ memory });
});
