import type { NextRequest } from "next/server";
import { passwordChangeSchema } from "@/lib/validation";
import { requireUser, SESSION_COOKIE } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { changePassword } from "@/lib/server/users";

/** Changes the password: current password + new password twice. Other sessions are signed out. */
export const POST = route(async (req: NextRequest) => {
  const user = await requireUser();
  // Same budget as sign-in: guessing the current password here is no easier than at /login.
  rateLimit("auth", `password:${user.id}`);
  const { currentPassword, newPassword } = await readJson(req, passwordChangeSchema);
  await changePassword(user.id, currentPassword, newPassword, req.cookies.get(SESSION_COOKIE)?.value);
  return json({ ok: true });
});
