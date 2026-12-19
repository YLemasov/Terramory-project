import type { NextRequest } from "next/server";
import { registerSchema } from "@/lib/validation";
import { createSession, setSessionCookie } from "@/lib/server/auth";
import { clientIp, json, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { publicUser, registerUser } from "@/lib/server/users";

export const POST = route(async (req: NextRequest) => {
  rateLimit("register", clientIp(req));
  const input = await readJson(req, registerSchema);
  const user = await registerUser(input);
  const { token, expiresAt } = await createSession(user.id, req.headers.get("user-agent"));
  await setSessionCookie(token, expiresAt);
  return json({ user: publicUser(user) }, { status: 201 });
});
