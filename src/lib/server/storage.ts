import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Metadata, type OutputInfo } from "sharp";
import { ACCEPTED_IMAGE_TYPES } from "@/lib/constants";
import { msg } from "@/i18n/msg";
import { ApiError } from "./http";

export function uploadRoot() {
  // Uploads live outside the bundle; tell Turbopack not to trace this path.
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.UPLOAD_DIR ?? "./data/uploads");
}

/** Resolves a storage key, refusing anything that escapes the upload root. */
function resolveKey(key: string) {
  const root = uploadRoot();
  const full = path.resolve(/*turbopackIgnore: true*/ root, key);
  if (!full.startsWith(root + path.sep)) throw new ApiError(400, "BAD_PATH", msg("errors.invalidPath"));
  return full;
}

const SHARP_FORMATS = new Set(["jpeg", "png", "webp", "avif", "heif"]);

export interface ProcessedImage {
  key: string;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Validates and re-encodes an uploaded image.
 * - The real format is detected from the bytes (the client's MIME type is not trusted).
 * - EXIF orientation is applied, then ALL metadata (including GPS EXIF,
 *   camera serials, XMP, ICC) is dropped: sharp writes no metadata unless
 *   `.withMetadata()` is called, which we never do.
 * - Images are resized and stored as WebP with a random file name.
 */
export async function processAndStoreImage(
  file: File,
  opts: { kind: "photos" | "avatars"; maxBytes: number; maxSize: number; square?: boolean },
): Promise<ProcessedImage> {
  if (file.size === 0) throw new ApiError(400, "EMPTY_FILE", msg("errors.emptyFile"));
  if (file.size > opts.maxBytes) {
    throw new ApiError(413, "FILE_TOO_LARGE", msg("errors.fileTooLarge", { mb: Math.round(opts.maxBytes / 1024 / 1024) }));
  }
  if (file.type && !(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    throw new ApiError(415, "UNSUPPORTED_IMAGE", msg("errors.unsupportedImage"));
  }
  const input = Buffer.from(await file.arrayBuffer());

  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: 50_000_000 }).metadata();
  } catch {
    throw new ApiError(415, "UNSUPPORTED_IMAGE", msg("errors.invalidImage"));
  }
  if (!meta.format || !SHARP_FORMATS.has(meta.format)) {
    throw new ApiError(415, "UNSUPPORTED_IMAGE", msg("errors.unsupportedImage"));
  }

  let pipeline = sharp(input, { limitInputPixels: 50_000_000, failOn: "error" }).rotate();
  pipeline = opts.square
    ? pipeline.resize(opts.maxSize, opts.maxSize, { fit: "cover", position: "attention" })
    : pipeline.resize(opts.maxSize, opts.maxSize, { fit: "inside", withoutEnlargement: true });

  let output: { data: Buffer; info: OutputInfo };
  try {
    output = await pipeline.webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  } catch {
    throw new ApiError(415, "UNSUPPORTED_IMAGE", msg("errors.imageNotProcessed"));
  }

  const key = `${opts.kind}/${randomUUID()}.webp`;
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, output.data);
  return { key, width: output.info.width, height: output.info.height, sizeBytes: output.data.length };
}

export async function readStoredFile(key: string) {
  try {
    return await readFile(resolveKey(key));
  } catch {
    return null;
  }
}

export async function deleteStoredFile(key: string | null | undefined) {
  if (!key) return;
  try {
    await unlink(resolveKey(key));
  } catch {
    /* already gone */
  }
}
