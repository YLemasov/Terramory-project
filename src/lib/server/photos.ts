import "server-only";
import { msg } from "@/i18n/msg";
import { LIMITS } from "@/lib/constants";
import { cleanText } from "@/lib/validation";
import type { SessionUser } from "./auth";
import { prisma } from "./db";
import { ApiError, forbidden, notFound } from "./http";
import { canView } from "./memories";
import { deleteStoredFile, processAndStoreImage, readStoredFile } from "./storage";

export async function addPhotos(memoryId: string, viewer: SessionUser, files: File[], altTexts: string[] = []) {
  const memory = await prisma.memory.findUnique({ where: { id: memoryId }, include: { _count: { select: { photos: true } } } });
  if (!memory || !canView(memory, viewer)) throw notFound();
  if (memory.userId !== viewer.id) throw forbidden(msg("errors.onlyAuthorCanAddPhotos"));
  if (files.length === 0) throw new ApiError(400, "NO_FILES", msg("errors.chooseImages"));
  if (memory._count.photos + files.length > LIMITS.photosPerMemory) {
    throw new ApiError(400, "TOO_MANY_PHOTOS", msg("errors.tooManyPhotos", { max: LIMITS.photosPerMemory }));
  }

  // Validate & process everything first so a bad file does not leave a half-saved upload.
  const processed = [];
  try {
    for (const file of files) {
      processed.push(await processAndStoreImage(file, { kind: "photos", maxBytes: LIMITS.photoMaxBytes, maxSize: 1920 }));
    }
  } catch (err) {
    await Promise.all(processed.map((p) => deleteStoredFile(p.key)));
    throw err;
  }

  const start = memory._count.photos;
  const created = await prisma.$transaction(
    processed.map((p, i) =>
      prisma.memoryPhoto.create({
        data: {
          memoryId,
          filePath: p.key,
          width: p.width,
          height: p.height,
          sizeBytes: p.sizeBytes,
          altText: altTexts[i] ? cleanText(altTexts[i]).slice(0, 200) || null : null,
          position: start + i,
        },
      }),
    ),
  );
  return created.map((p) => ({ id: p.id, url: `/api/photos/${p.id}`, width: p.width, height: p.height, alt: p.altText ?? "" }));
}

export async function deletePhoto(photoId: string, viewer: SessionUser) {
  const photo = await prisma.memoryPhoto.findUnique({ where: { id: photoId }, include: { memory: true } });
  if (!photo || !canView(photo.memory, viewer)) throw notFound("photo");
  if (photo.memory.userId !== viewer.id) throw forbidden(msg("errors.onlyAuthorCanRemovePhotos"));
  await prisma.memoryPhoto.delete({ where: { id: photoId } });
  await deleteStoredFile(photo.filePath);
}

/** Returns the image bytes only if the viewer may see the parent memory. */
export async function readPhoto(photoId: string, viewer: SessionUser | null) {
  const photo = await prisma.memoryPhoto.findUnique({ where: { id: photoId }, include: { memory: true } });
  if (!photo || !canView(photo.memory, viewer)) return null;
  const data = await readStoredFile(photo.filePath);
  if (!data) return null;
  return { data, isPublic: photo.memory.visibility === "PUBLIC" && photo.memory.status === "ACTIVE" };
}

export async function setAvatar(viewer: SessionUser, file: File) {
  const processed = await processAndStoreImage(file, { kind: "avatars", maxBytes: LIMITS.avatarMaxBytes, maxSize: 256, square: true });
  const old = await prisma.user.findUnique({ where: { id: viewer.id }, select: { avatarPath: true } });
  await prisma.user.update({ where: { id: viewer.id }, data: { avatarPath: processed.key } });
  await deleteStoredFile(old?.avatarPath);
  return processed.key;
}

export async function removeAvatar(viewer: SessionUser) {
  const old = await prisma.user.findUnique({ where: { id: viewer.id }, select: { avatarPath: true } });
  await prisma.user.update({ where: { id: viewer.id }, data: { avatarPath: null } });
  await deleteStoredFile(old?.avatarPath);
}
