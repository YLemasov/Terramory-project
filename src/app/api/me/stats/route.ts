import { requireUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";
import { userStats } from "@/lib/server/memories";

export const GET = route(async () => {
  const user = await requireUser();
  return json({ stats: await userStats(user.id) });
});
