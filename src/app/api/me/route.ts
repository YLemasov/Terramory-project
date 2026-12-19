import type { NextRequest } from "next/server";
import { profileUpdateSchema } from "@/lib/validation";
import { requireUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { publicUser, updateProfile } from "@/lib/server/users";

export const GET = route(async () => {
  const user = await requireUser();
  return json({ user: publicUser(user) });
});

/** Changes the display name and/or the username. */
export const PATCH = route(async (req: NextRequest) => {
  const user = await requireUser();
  rateLimit("write", user.id);
  const input = await readJson(req, profileUpdateSchema);
  const updated = await updateProfile(user.id, input);
  return json({ user: publicUser(updated) });
});
