import type { NextRequest } from "next/server";
import { msg } from "@/i18n/msg";
import { requireUser } from "@/lib/server/auth";
import { ApiError, json, route } from "@/lib/server/http";
import { removeAvatar, setAvatar } from "@/lib/server/photos";
import { rateLimit } from "@/lib/server/rate-limit";

export const POST = route(async (req: NextRequest) => {
  const user = await requireUser();
  rateLimit("upload", user.id);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError(400, "INVALID_FORM", msg("errors.expectedMultipart"));
  }
  const file = form.get("avatar");
  if (!file || typeof file === "string") throw new ApiError(400, "NO_FILES", msg("errors.chooseImage"));
  await setAvatar(user, file);
  return json({ ok: true }, { status: 201 });
});

export const DELETE = route(async () => {
  const user = await requireUser();
  await removeAvatar(user);
  return json({ ok: true });
});
