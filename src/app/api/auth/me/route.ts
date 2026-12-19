import { getCurrentUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";
import { publicUser } from "@/lib/server/users";

export const GET = route(async () => {
  const user = await getCurrentUser();
  return json({ user: user ? publicUser(user) : null });
});
