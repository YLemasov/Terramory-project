import "server-only";
import type { RegisterInputType } from "./users-types";
import { msg } from "@/i18n/msg";
import { avatarUrl, hashToken, type SessionUser } from "./auth";
import { prisma } from "./db";
import { ApiError } from "./http";
import { getDummyHash, hashPassword, verifyPassword } from "./password";

export async function registerUser(input: RegisterInputType) {
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { username: input.username }] },
    select: { email: true, username: true },
  });
  if (existing) {
    const fields: Record<string, string> = {};
    if (existing.email === input.email) fields.email = msg("errors.emailTaken");
    if (existing.username === input.username) fields.username = msg("errors.usernameTaken");
    throw new ApiError(409, "ACCOUNT_EXISTS", Object.values(fields)[0], fields);
  }
  return prisma.user.create({
    data: {
      username: input.username,
      displayName: input.displayName,
      email: input.email,
      passwordHash: await hashPassword(input.password),
    },
  });
}

/** Verifies credentials. Takes the same time whether or not the email exists. */
export async function authenticate(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    await verifyPassword(password, await getDummyHash());
    return null;
  }
  return (await verifyPassword(password, user.passwordHash)) ? user : null;
}

export function publicUser(u: SessionUser) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    email: u.email,
    role: u.role,
    avatarUrl: avatarUrl(u),
  };
}

/** Updates the display name and/or the username. A taken username is a 409 with a field error. */
export async function updateProfile(userId: string, input: { displayName?: string; username?: string }) {
  if (input.username !== undefined) {
    const owner = await prisma.user.findUnique({ where: { username: input.username }, select: { id: true } });
    if (owner && owner.id !== userId) usernameTaken();
  }
  try {
    return await prisma.user.update({ where: { id: userId }, data: input });
  } catch (err) {
    // Two people claiming the same name at the same moment: the unique index decides.
    if ((err as { code?: string }).code === "P2002") usernameTaken();
    throw err;
  }
}

function usernameTaken(): never {
  const message = msg("errors.usernameTaken");
  throw new ApiError(409, "USERNAME_TAKEN", message, { username: message });
}

/**
 * Changes the password after checking the current one, then signs out every
 * other session of the user (a stolen session cannot outlive a password change).
 */
export async function changePassword(userId: string, currentPassword: string, newPassword: string, currentSessionToken: string | undefined) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    const message = msg("errors.wrongCurrentPassword");
    throw new ApiError(400, "WRONG_PASSWORD", message, { currentPassword: message });
  }
  const passwordHash = await hashPassword(newPassword);
  const keep = currentSessionToken ? hashToken(currentSessionToken) : "";
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.session.deleteMany({ where: { userId, id: { not: keep } } }),
  ]);
}
