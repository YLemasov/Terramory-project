import type { NextRequest } from "next/server";
import { msg } from "@/i18n/msg";
import { loginSchema } from "@/lib/validation";
import { createSession, setSessionCookie } from "@/lib/server/auth";
import { ApiError, clientIp, json, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { authenticate, publicUser } from "@/lib/server/users";

export const POST = route(async (req: NextRequest) => {
  rateLimit("auth", clientIp(req));
  const { email, password } = await readJson(req, loginSchema);
  const user = await authenticate(email, password);
  if (!user) throw new ApiError(401, "INVALID_CREDENTIALS", msg("errors.invalidCredentials"));
  const { token, expiresAt } = await createSession(user.id, req.headers.get("user-agent"));
  await setSessionCookie(token, expiresAt);
  return json({ user: publicUser(user) });
});
