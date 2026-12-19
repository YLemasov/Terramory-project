import type { NextRequest } from "next/server";
import { msg } from "@/i18n/msg";
import { LIMITS } from "@/lib/constants";
import { requireUser } from "@/lib/server/auth";
import { ApiError, json, route } from "@/lib/server/http";
import { addPhotos } from "@/lib/server/photos";
import { rateLimit } from "@/lib/server/rate-limit";

/** Upload one or more photos (multipart/form-data, field name "photos", optional "alt" per photo). */
export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/memories/[id]/photos">) => {
  const user = await requireUser();
  rateLimit("upload", user.id);
  const { id } = await ctx.params;
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > LIMITS.photoMaxBytes * LIMITS.photosPerMemory + 1024 * 1024) {
    throw new ApiError(413, "PAYLOAD_TOO_LARGE", msg("errors.uploadTooLarge"));
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError(400, "INVALID_FORM", msg("errors.expectedMultipart"));
  }
  const files = form.getAll("photos").filter((f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in f);
  const alts = form.getAll("alt").map((a) => (typeof a === "string" ? a : ""));
  const photos = await addPhotos(id, user, files, alts);
  return json({ photos }, { status: 201 });
});
