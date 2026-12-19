import { destroyCurrentSession } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";

export const POST = route(async () => {
  await destroyCurrentSession();
  return json({ ok: true });
});
