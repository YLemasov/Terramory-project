import type { NextRequest } from "next/server";
import { memoryUpdateSchema } from "@/lib/validation";
import { getCurrentUser, requireUser } from "@/lib/server/auth";
import { clientIp, json, readJson, route } from "@/lib/server/http";
import { deleteMemory, getMemoryOrThrow, updateMemory } from "@/lib/server/memories";
import { rateLimit } from "@/lib/server/rate-limit";

type Ctx = RouteContext<"/api/memories/[id]">;

export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  rateLimit("read", clientIp(req));
  const { id } = await ctx.params;
  const viewer = await getCurrentUser();
  return json({ memory: await getMemoryOrThrow(id, viewer) });
});

export const PATCH = route(async (req: NextRequest, ctx: Ctx) => {
  const user = await requireUser();
  rateLimit("write", user.id);
  const { id } = await ctx.params;
  const input = await readJson(req, memoryUpdateSchema);
  return json({ memory: await updateMemory(id, user, input) });
});

export const DELETE = route(async (_req: NextRequest, ctx: Ctx) => {
  const user = await requireUser();
  rateLimit("write", user.id);
  const { id } = await ctx.params;
  await deleteMemory(id, user);
  return json({ ok: true });
});
