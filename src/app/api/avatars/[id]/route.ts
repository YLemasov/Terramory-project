import type { NextRequest } from "next/server";
import { prisma } from "@/lib/server/db";
import { notFound, route } from "@/lib/server/http";
import { readStoredFile } from "@/lib/server/storage";

/** Avatars are public profile pictures. */
export const GET = route(async (_req: NextRequest, ctx: RouteContext<"/api/avatars/[id]">) => {
  const { id } = await ctx.params;
  const user = await prisma.user.findUnique({ where: { id }, select: { avatarPath: true } });
  const data = user?.avatarPath ? await readStoredFile(user.avatarPath) : null;
  if (!data) throw notFound("avatar");
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400" },
  });
});
