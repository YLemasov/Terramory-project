import type { NextRequest } from "next/server";
import { listQuerySchema, memoryCreateSchema } from "@/lib/validation";
import { getCurrentUser, requireUser } from "@/lib/server/auth";
import { clientIp, json, readJson, route, searchParamsObject } from "@/lib/server/http";
import { createMemory, listMemories } from "@/lib/server/memories";
import { rateLimit } from "@/lib/server/rate-limit";

/** List memories visible to the viewer, with filters, sorting and pagination. */
export const GET = route(async (req: NextRequest) => {
  rateLimit("read", clientIp(req));
  const viewer = await getCurrentUser();
  const query = listQuerySchema.parse(searchParamsObject(req));
  return json(await listMemories(viewer, query));
});

/** Create a memory (JSON). Photos are uploaded afterwards to /api/memories/:id/photos. */
export const POST = route(async (req: NextRequest) => {
  const user = await requireUser();
  rateLimit("write", user.id);
  const input = await readJson(req, memoryCreateSchema);
  const memory = await createMemory(user, input);
  return json({ memory }, { status: 201 });
});
