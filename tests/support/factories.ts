import { prisma } from "@/lib/server/db";
import type { SessionUser } from "@/lib/server/auth";
import { createMemory } from "@/lib/server/memories";
import type { MemoryCreateInput } from "@/lib/validation";

let n = 0;

export async function makeUser(role: "USER" | "ADMIN" = "USER"): Promise<SessionUser> {
  n += 1;
  const u = await prisma.user.create({
    data: {
      username: `user${Date.now() % 100000}${n}`,
      displayName: `User ${n}`,
      email: `user${n}-${Date.now()}@test.local`,
      passwordHash: "x",
      role,
    },
  });
  return { id: u.id, username: u.username, displayName: u.displayName, email: u.email, avatarPath: null, role: u.role };
}

export function memoryInput(over: Partial<MemoryCreateInput> = {}): MemoryCreateInput {
  return {
    title: "A test memory",
    description: "Something happened here",
    latitude: 56.9496,
    longitude: 24.1052,
    address: "Test street 1",
    category: "FUNNY",
    eventDate: "2020-05-05",
    visibility: "PUBLIC",
    locationPrecision: "EXACT",
    ...over,
  };
}

export function makeMemory(owner: SessionUser, over: Partial<MemoryCreateInput> = {}) {
  return createMemory(owner, memoryInput(over));
}
