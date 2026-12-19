import type { NextRequest } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/server/auth";
import { json, notFound, route } from "@/lib/server/http";
import { deletePhoto, readPhoto } from "@/lib/server/photos";
import { rateLimit } from "@/lib/server/rate-limit";

type Ctx = RouteContext<"/api/photos/[id]">;

/** Serves a photo only if the viewer may see its memory. */
export const GET = route(async (_req: NextRequest, ctx: Ctx) => {
  const { id } = await ctx.params;
  const viewer = await getCurrentUser();
  const photo = await readPhoto(id, viewer);
  if (!photo) throw notFound("photo");
  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": photo.isPublic ? "public, max-age=3600" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const DELETE = route(async (_req: NextRequest, ctx: Ctx) => {
  const user = await requireUser();
  rateLimit("write", user.id);
  const { id } = await ctx.params;
  await deletePhoto(id, user);
  return json({ ok: true });
});
