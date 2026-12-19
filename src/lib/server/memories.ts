import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { LIMITS, REACTION_TYPES, type MapMode, type ReactionType } from "@/lib/constants";
import { crossesAntimeridian, parseBBox, publicPosition, type BBox } from "@/lib/geo";
import type { ListQuery, MemoryCreateInput, MemoryUpdateInput } from "@/lib/validation";
import { avatarUrl, type SessionUser } from "./auth";
import { prisma } from "./db";
import { msg } from "@/i18n/msg";
import { tryReverseGeocode } from "./geocoding";
import { ApiError, forbidden, notFound, unauthorized } from "./http";
import { deleteStoredFile } from "./storage";

/**
 * Privacy model
 * -------------
 * A memory is visible to a viewer when the viewer is its author, or when it
 * is PUBLIC and ACTIVE (not hidden by moderation). Every query below goes
 * through `visibleWhere`, so private memories can never be returned to other
 * users by any endpoint. Non-authors also never receive the exact
 * coordinates or street address of memories published with an approximate
 * location.
 */

type Viewer = SessionUser | null;

export function visibleWhere(viewer: Viewer): Prisma.MemoryWhereInput {
  const publicWhere: Prisma.MemoryWhereInput = { visibility: "PUBLIC", status: "ACTIVE" };
  return viewer ? { OR: [{ userId: viewer.id }, publicWhere] } : publicWhere;
}

export function canView(memory: { userId: string; visibility: string; status: string }, viewer: Viewer) {
  if (viewer && memory.userId === viewer.id) return true;
  return memory.visibility === "PUBLIC" && memory.status === "ACTIVE";
}

const memoryInclude = {
  user: { select: { id: true, username: true, displayName: true, avatarPath: true } },
  photos: { orderBy: { position: "asc" } },
} satisfies Prisma.MemoryInclude;

type MemoryRow = Prisma.MemoryGetPayload<{ include: typeof memoryInclude }>;

export interface MemoryDTO {
  id: string;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  locationPrecision: string;
  address: string | null;
  city: string | null;
  country: string | null;
  countryCode: string | null;
  category: string;
  eventDate: string;
  visibility: string;
  status: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  author: { id: string; username: string; displayName: string; avatarUrl: string | null };
  photos: { id: string; url: string; width: number; height: number; alt: string }[];
  reactions: { counts: Record<ReactionType, number>; total: number; mine: ReactionType | null };
  bookmarked: boolean;
  isOwner: boolean;
}

function emptyCounts(): Record<ReactionType, number> {
  return Object.fromEntries(REACTION_TYPES.map((t) => [t, 0])) as Record<ReactionType, number>;
}

/** Converts DB rows into API objects, applying per-viewer privacy rules. */
export async function toDTOs(rows: MemoryRow[], viewer: Viewer): Promise<MemoryDTO[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [grouped, mine, bookmarks] = await Promise.all([
    prisma.reaction.groupBy({ by: ["memoryId", "type"], where: { memoryId: { in: ids } }, _count: { _all: true } }),
    viewer
      ? prisma.reaction.findMany({ where: { userId: viewer.id, memoryId: { in: ids } }, select: { memoryId: true, type: true } })
      : Promise.resolve([]),
    viewer
      ? prisma.bookmark.findMany({ where: { userId: viewer.id, memoryId: { in: ids } }, select: { memoryId: true } })
      : Promise.resolve([]),
  ]);

  const counts = new Map<string, Record<ReactionType, number>>();
  for (const g of grouped) {
    const c = counts.get(g.memoryId) ?? emptyCounts();
    if ((REACTION_TYPES as readonly string[]).includes(g.type)) c[g.type as ReactionType] = g._count._all;
    counts.set(g.memoryId, c);
  }
  const mineMap = new Map(mine.map((r) => [r.memoryId, r.type as ReactionType]));
  const bookmarked = new Set(bookmarks.map((b) => b.memoryId));

  return rows.map((m) => {
    const isOwner = viewer?.id === m.userId;
    const showExact = isOwner || m.locationPrecision === "EXACT";
    const c = counts.get(m.id) ?? emptyCounts();
    return {
      id: m.id,
      title: m.title,
      description: m.description,
      latitude: isOwner ? m.latitude : m.publicLatitude,
      longitude: isOwner ? m.longitude : m.publicLongitude,
      locationPrecision: m.locationPrecision,
      address: showExact ? m.address : null,
      city: m.city,
      country: m.country,
      countryCode: m.countryCode,
      category: m.category,
      eventDate: m.eventDate.toISOString().slice(0, 10),
      visibility: m.visibility,
      status: m.status,
      isDemo: m.isDemo,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
      publishedAt: m.publishedAt?.toISOString() ?? null,
      author: {
        id: m.user.id,
        username: m.user.username,
        displayName: m.user.displayName,
        avatarUrl: avatarUrl(m.user),
      },
      photos: m.photos.map((p) => ({
        id: p.id,
        url: `/api/photos/${p.id}`,
        width: p.width,
        height: p.height,
        alt: p.altText || `Photo for “${m.title}”`,
      })),
      reactions: { counts: c, total: Object.values(c).reduce((a, b) => a + b, 0), mine: mineMap.get(m.id) ?? null },
      bookmarked: bookmarked.has(m.id),
      isOwner,
    };
  });
}

function bboxWhere(b: BBox, latField: "latitude" | "publicLatitude", lngField: "longitude" | "publicLongitude") {
  const lat = { [latField]: { gte: b.south, lte: b.north } };
  if (crossesAntimeridian(b)) {
    return { AND: [lat, { OR: [{ [lngField]: { gte: b.west } }, { [lngField]: { lte: b.east } }] }] } as Prisma.MemoryWhereInput;
  }
  return { AND: [lat, { [lngField]: { gte: b.west, lte: b.east } }] } as Prisma.MemoryWhereInput;
}

interface FilterInput {
  mode: MapMode;
  bbox?: string;
  categories?: string[];
  from?: string;
  to?: string;
  ids?: string[];
  q?: string | null;
}

/** Builds the WHERE clause for map/list queries. Always includes the privacy filter. */
export function buildWhere(viewer: Viewer, f: FilterInput): Prisma.MemoryWhereInput {
  const and: Prisma.MemoryWhereInput[] = [];
  if (f.mode === "mine") {
    if (!viewer) throw unauthorized();
    and.push({ userId: viewer.id });
  } else {
    and.push({ visibility: "PUBLIC", status: "ACTIVE" });
  }
  if (f.bbox) {
    const b = parseBBox(f.bbox);
    if (!b) throw new ApiError(400, "INVALID_BBOX", msg("errors.invalidBbox"));
    and.push(f.mode === "mine" ? bboxWhere(b, "latitude", "longitude") : bboxWhere(b, "publicLatitude", "publicLongitude"));
  }
  if (f.categories?.length) and.push({ category: { in: f.categories } });
  if (f.from) and.push({ eventDate: { gte: new Date(`${f.from}T00:00:00Z`) } });
  if (f.to) and.push({ eventDate: { lte: new Date(`${f.to}T23:59:59Z`) } });
  if (f.ids?.length) and.push({ id: { in: f.ids } });
  if (f.q) and.push({ OR: [{ title: { contains: f.q } }, { description: { contains: f.q } }, { city: { contains: f.q } }, { country: { contains: f.q } }] });
  // Defence in depth: the privacy filter is always applied on top.
  and.push(visibleWhere(viewer));
  return { AND: and };
}

function orderBy(sort: ListQuery["sort"], mode: MapMode): Prisma.MemoryOrderByWithRelationInput[] {
  switch (sort) {
    case "popular":
      return [{ reactionCount: "desc" }, { createdAt: "desc" }];
    case "event_desc":
      return [{ eventDate: "desc" }, { createdAt: "desc" }];
    case "event_asc":
      return [{ eventDate: "asc" }, { createdAt: "asc" }];
    default:
      return mode === "explore" ? [{ publishedAt: "desc" }, { createdAt: "desc" }] : [{ createdAt: "desc" }];
  }
}

export async function listMemories(viewer: Viewer, q: ListQuery) {
  const where = buildWhere(viewer, q);
  const [rows, total] = await Promise.all([
    prisma.memory.findMany({
      where,
      include: memoryInclude,
      orderBy: orderBy(q.sort, q.mode),
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.memory.count({ where }),
  ]);
  return {
    items: await toDTOs(rows, viewer),
    page: q.page,
    pageSize: q.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
  };
}

/** Lightweight points for the map plus area statistics. */
export async function mapPoints(viewer: Viewer, f: FilterInput) {
  const where = buildWhere(viewer, f);
  const exact = f.mode === "mine";
  const [rows, total, authors] = await Promise.all([
    prisma.memory.findMany({
      where,
      select: { id: true, category: true, latitude: exact, longitude: exact, publicLatitude: !exact, publicLongitude: !exact },
      orderBy: { createdAt: "desc" },
      take: LIMITS.mapPointsMax,
    }),
    prisma.memory.count({ where }),
    prisma.memory.groupBy({ by: ["userId"], where }),
  ]);
  return {
    points: rows.map((r) => ({
      id: r.id,
      category: r.category,
      lat: (exact ? r.latitude : r.publicLatitude) as number,
      lng: (exact ? r.longitude : r.publicLongitude) as number,
    })),
    stats: { stories: total, authors: authors.length },
    truncated: total > rows.length,
  };
}

export async function getMemory(id: string, viewer: Viewer) {
  const row = await prisma.memory.findUnique({ where: { id }, include: memoryInclude });
  if (!row || !canView(row, viewer)) return null;
  const [dto] = await toDTOs([row], viewer);
  return dto;
}

export async function getMemoryOrThrow(id: string, viewer: Viewer) {
  const dto = await getMemory(id, viewer);
  if (!dto) throw notFound();
  return dto;
}

/** Loads a memory the viewer owns, or throws 404/403. */
async function ownedMemory(id: string, viewer: SessionUser) {
  const memory = await prisma.memory.findUnique({ where: { id } });
  if (!memory || !canView(memory, viewer)) throw notFound();
  if (memory.userId !== viewer.id) throw forbidden(msg("errors.onlyAuthorCanEdit"));
  return memory;
}

export async function createMemory(viewer: SessionUser, input: MemoryCreateInput) {
  const pub = publicPosition(input.latitude, input.longitude, input.locationPrecision);
  const geo = await tryReverseGeocode(input.latitude, input.longitude);
  const created = await prisma.memory.create({
    data: {
      userId: viewer.id,
      title: input.title,
      description: input.description,
      latitude: input.latitude,
      longitude: input.longitude,
      publicLatitude: pub.lat,
      publicLongitude: pub.lng,
      locationPrecision: input.locationPrecision,
      address: input.address ?? geo?.label ?? null,
      city: geo?.city ?? null,
      country: geo?.country ?? null,
      countryCode: geo?.countryCode ?? null,
      category: input.category,
      eventDate: new Date(`${input.eventDate}T00:00:00Z`),
      visibility: input.visibility,
      publishedAt: input.visibility === "PUBLIC" ? new Date() : null,
    },
    include: memoryInclude,
  });
  const [dto] = await toDTOs([created], viewer);
  return dto;
}

export async function updateMemory(id: string, viewer: SessionUser, input: MemoryUpdateInput) {
  const memory = await ownedMemory(id, viewer);
  const data: Prisma.MemoryUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.category !== undefined) data.category = input.category;
  if (input.eventDate !== undefined) data.eventDate = new Date(`${input.eventDate}T00:00:00Z`);
  if (input.visibility !== undefined) {
    data.visibility = input.visibility;
    if (input.visibility === "PUBLIC" && !memory.publishedAt) data.publishedAt = new Date();
  }
  if (input.address !== undefined) data.address = input.address;

  const lat = input.latitude ?? memory.latitude;
  const lng = input.longitude ?? memory.longitude;
  const precision = input.locationPrecision ?? (memory.locationPrecision as "EXACT" | "APPROXIMATE");
  const moved = lat !== memory.latitude || lng !== memory.longitude;
  if (moved || precision !== memory.locationPrecision) {
    const pub = publicPosition(lat, lng, precision);
    Object.assign(data, { latitude: lat, longitude: lng, publicLatitude: pub.lat, publicLongitude: pub.lng, locationPrecision: precision });
  }
  if (moved) {
    const geo = await tryReverseGeocode(lat, lng);
    data.city = geo?.city ?? null;
    data.country = geo?.country ?? null;
    data.countryCode = geo?.countryCode ?? null;
    if (input.address === undefined) data.address = geo?.label ?? null;
  }

  const updated = await prisma.memory.update({ where: { id }, data, include: memoryInclude });
  const [dto] = await toDTOs([updated], viewer);
  return dto;
}

export async function deleteMemory(id: string, viewer: SessionUser) {
  await ownedMemory(id, viewer);
  const photos = await prisma.memoryPhoto.findMany({ where: { memoryId: id }, select: { filePath: true } });
  await prisma.memory.delete({ where: { id } });
  await Promise.all(photos.map((p) => deleteStoredFile(p.filePath)));
}

/** Throws 404 unless the viewer may see the memory and it is public (reactions/bookmarks/reports). */
async function publicMemory(id: string, viewer: SessionUser) {
  const memory = await prisma.memory.findUnique({ where: { id } });
  if (!memory || !canView(memory, viewer)) throw notFound();
  if (memory.visibility !== "PUBLIC") {
    throw new ApiError(400, "NOT_PUBLIC", msg("errors.memoryNotPublic"));
  }
  return memory;
}

async function reactionSummary(memoryId: string, viewer: SessionUser) {
  const [grouped, mine] = await Promise.all([
    prisma.reaction.groupBy({ by: ["type"], where: { memoryId }, _count: { _all: true } }),
    prisma.reaction.findUnique({ where: { userId_memoryId: { userId: viewer.id, memoryId } } }),
  ]);
  const counts = emptyCounts();
  for (const g of grouped) counts[g.type as ReactionType] = g._count._all;
  return { counts, total: Object.values(counts).reduce((a, b) => a + b, 0), mine: (mine?.type as ReactionType) ?? null };
}

/** Sets (creates or changes) the viewer's single reaction on a memory. */
export async function setReaction(memoryId: string, viewer: SessionUser, type: ReactionType) {
  await publicMemory(memoryId, viewer);
  await prisma.$transaction(async (tx) => {
    const existing = await tx.reaction.findUnique({ where: { userId_memoryId: { userId: viewer.id, memoryId } } });
    if (existing) {
      if (existing.type !== type) await tx.reaction.update({ where: { id: existing.id }, data: { type } });
    } else {
      await tx.reaction.create({ data: { userId: viewer.id, memoryId, type } });
      await tx.memory.update({ where: { id: memoryId }, data: { reactionCount: { increment: 1 } } });
    }
  });
  return reactionSummary(memoryId, viewer);
}

export async function removeReaction(memoryId: string, viewer: SessionUser) {
  const memory = await prisma.memory.findUnique({ where: { id: memoryId } });
  if (!memory || !canView(memory, viewer)) throw notFound();
  await prisma.$transaction(async (tx) => {
    const deleted = await tx.reaction.deleteMany({ where: { userId: viewer.id, memoryId } });
    if (deleted.count > 0) {
      await tx.memory.update({ where: { id: memoryId }, data: { reactionCount: { decrement: deleted.count } } });
    }
  });
  return reactionSummary(memoryId, viewer);
}

export async function setBookmark(memoryId: string, viewer: SessionUser, on: boolean) {
  if (on) {
    await publicMemory(memoryId, viewer);
    await prisma.bookmark.upsert({
      where: { userId_memoryId: { userId: viewer.id, memoryId } },
      create: { userId: viewer.id, memoryId },
      update: {},
    });
  } else {
    await prisma.bookmark.deleteMany({ where: { userId: viewer.id, memoryId } });
  }
  return { bookmarked: on };
}

export async function listBookmarks(viewer: SessionUser, page = 1, pageSize = 20) {
  // Bookmarked stories that were later made private or hidden disappear automatically.
  const where: Prisma.MemoryWhereInput = { AND: [{ bookmarks: { some: { userId: viewer.id } } }, visibleWhere(viewer)] };
  const [rows, total] = await Promise.all([
    prisma.memory.findMany({ where, include: memoryInclude, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.memory.count({ where }),
  ]);
  return { items: await toDTOs(rows, viewer), total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export async function reportMemory(memoryId: string, viewer: SessionUser, reason: string, details: string | null | undefined) {
  const memory = await publicMemory(memoryId, viewer);
  if (memory.userId === viewer.id) throw new ApiError(400, "OWN_MEMORY", msg("errors.ownMemoryReport"));
  try {
    await prisma.report.create({ data: { reporterId: viewer.id, memoryId, reason, details: details ?? null } });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") {
      throw new ApiError(409, "ALREADY_REPORTED", msg("errors.alreadyReported"));
    }
    throw err;
  }
  return { ok: true };
}

/** A random public memory (for the "Random story" button). */
export async function randomPublicMemory(excludeId?: string) {
  const where: Prisma.MemoryWhereInput = { visibility: "PUBLIC", status: "ACTIVE", ...(excludeId ? { id: { not: excludeId } } : {}) };
  const count = await prisma.memory.count({ where });
  if (count === 0) return null;
  const skip = Math.floor(Math.random() * count);
  const m = await prisma.memory.findFirst({
    where,
    skip,
    orderBy: { id: "asc" },
    select: { id: true, publicLatitude: true, publicLongitude: true },
  });
  return m ? { id: m.id, lat: m.publicLatitude, lng: m.publicLongitude } : null;
}

/** Personal statistics for the profile page. Only ever computed for the viewer themselves. */
export async function userStats(userId: string) {
  const [memories, reactionsReceived, bookmarksCount] = await Promise.all([
    prisma.memory.findMany({
      where: { userId },
      select: { visibility: true, category: true, city: true, country: true, countryCode: true, eventDate: true },
    }),
    prisma.reaction.count({ where: { memory: { userId } } }),
    prisma.bookmark.count({ where: { userId } }),
  ]);
  const countries = new Map<string, string>();
  const cities = new Set<string>();
  const byCategory: Record<string, number> = {};
  const byYear: Record<string, number> = {};
  for (const m of memories) {
    if (m.countryCode) countries.set(m.countryCode, m.country ?? m.countryCode);
    if (m.city) cities.add(`${m.city}|${m.countryCode ?? ""}`);
    byCategory[m.category] = (byCategory[m.category] ?? 0) + 1;
    const y = String(m.eventDate.getUTCFullYear());
    byYear[y] = (byYear[y] ?? 0) + 1;
  }
  const dates = memories.map((m) => m.eventDate.getTime()).sort((a, b) => a - b);
  return {
    total: memories.length,
    public: memories.filter((m) => m.visibility === "PUBLIC").length,
    private: memories.filter((m) => m.visibility === "PRIVATE").length,
    countries: countries.size,
    countryList: [...countries.entries()].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name)),
    cities: cities.size,
    reactionsReceived,
    bookmarks: bookmarksCount,
    byCategory,
    byYear,
    firstEvent: dates.length ? new Date(dates[0]).toISOString().slice(0, 10) : null,
    lastEvent: dates.length ? new Date(dates[dates.length - 1]).toISOString().slice(0, 10) : null,
  };
}

/** The viewer's own memories ordered by event date (timeline). */
export async function timeline(viewer: SessionUser, visibility?: "PUBLIC" | "PRIVATE") {
  const rows = await prisma.memory.findMany({
    where: { userId: viewer.id, ...(visibility ? { visibility } : {}) },
    include: memoryInclude,
    orderBy: [{ eventDate: "desc" }, { createdAt: "desc" }],
    take: 500,
  });
  return toDTOs(rows, viewer);
}

export { memoryInclude };
