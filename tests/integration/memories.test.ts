import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/server/db";
import {
  deleteMemory,
  getMemory,
  listBookmarks,
  listMemories,
  mapPoints,
  randomPublicMemory,
  removeReaction,
  reportMemory,
  setBookmark,
  setReaction,
  updateMemory,
  userStats,
} from "@/lib/server/memories";
import { listReports, resolveReport } from "@/lib/server/moderation";
import { listQuerySchema } from "@/lib/validation";
import { makeMemory, makeUser } from "../support/factories";

const q = (over: Record<string, unknown> = {}) => listQuerySchema.parse({ pageSize: "50", ...over });

describe("privacy", () => {
  it("never returns a private memory to other users or anonymous visitors", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const secret = await makeMemory(alice, { title: "Alice's secret", visibility: "PRIVATE" });

    expect(await getMemory(secret.id, alice)).not.toBeNull();
    expect(await getMemory(secret.id, bob)).toBeNull();
    expect(await getMemory(secret.id, null)).toBeNull();

    const explore = await listMemories(bob, q({ mode: "explore" }));
    expect(explore.items.find((m) => m.id === secret.id)).toBeUndefined();

    // Even explicitly asking for the id does not leak it.
    const byId = await listMemories(bob, q({ ids: secret.id }));
    expect(byId.items).toHaveLength(0);

    const points = await mapPoints(null, { mode: "explore", bbox: "-180,-90,180,90" });
    expect(points.points.find((p) => p.id === secret.id)).toBeUndefined();
  });

  it("'mine' mode returns all of the viewer's memories and requires sign-in", async () => {
    const alice = await makeUser();
    await makeMemory(alice, { visibility: "PRIVATE" });
    await makeMemory(alice, { visibility: "PUBLIC" });
    const mine = await listMemories(alice, q({ mode: "mine" }));
    expect(mine.total).toBe(2);
    await expect(listMemories(null, q({ mode: "mine" }))).rejects.toMatchObject({ status: 401 });
  });

  it("hides exact coordinates and street address of approximate memories from others", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const m = await makeMemory(alice, { latitude: 56.9512345, longitude: 24.1134567, address: "Secret street 5", locationPrecision: "APPROXIMATE" });

    const asOwner = (await getMemory(m.id, alice))!;
    expect(asOwner.latitude).toBe(56.9512345);
    expect(asOwner.address).toBe("Secret street 5");

    const asOther = (await getMemory(m.id, bob))!;
    expect(asOther.latitude).not.toBe(56.9512345);
    expect(asOther.longitude).not.toBe(24.1134567);
    expect(asOther.address).toBeNull();

    const pts = await mapPoints(bob, { mode: "explore", bbox: "24,56,25,57" });
    const p = pts.points.find((x) => x.id === m.id)!;
    expect(p.lat).toBe(asOther.latitude);
  });

  it("hidden (moderated) memories disappear from public listings but stay visible to the author", async () => {
    const alice = await makeUser();
    const m = await makeMemory(alice);
    await prisma.memory.update({ where: { id: m.id }, data: { status: "HIDDEN" } });
    expect(await getMemory(m.id, null)).toBeNull();
    expect(await getMemory(m.id, alice)).not.toBeNull();
  });
});

describe("ownership", () => {
  it("only the author can edit or delete", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const m = await makeMemory(alice);
    await expect(updateMemory(m.id, bob, { title: "hacked" })).rejects.toMatchObject({ status: 403 });
    await expect(deleteMemory(m.id, bob)).rejects.toMatchObject({ status: 403 });
    const updated = await updateMemory(m.id, alice, { title: "Renamed" });
    expect(updated.title).toBe("Renamed");
    await deleteMemory(m.id, alice);
    expect(await getMemory(m.id, alice)).toBeNull();
  });

  it("editing a private memory of someone else looks like 404", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const m = await makeMemory(alice, { visibility: "PRIVATE" });
    await expect(updateMemory(m.id, bob, { title: "x" })).rejects.toMatchObject({ status: 404 });
  });

  it("publishing sets publishedAt, and changing precision recomputes the public point", async () => {
    const alice = await makeUser();
    const m = await makeMemory(alice, { visibility: "PRIVATE" });
    expect(m.publishedAt).toBeNull();
    const pub = await updateMemory(m.id, alice, { visibility: "PUBLIC", locationPrecision: "APPROXIMATE" });
    expect(pub.publishedAt).not.toBeNull();
    const row = await prisma.memory.findUniqueOrThrow({ where: { id: m.id } });
    expect(row.publicLatitude).not.toBe(row.latitude);
  });
});

describe("reactions", () => {
  it("one reaction per user, can be changed and removed; counter stays in sync", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const carol = await makeUser();
    const m = await makeMemory(alice);

    let r = await setReaction(m.id, bob, "FUNNY");
    expect(r.counts.FUNNY).toBe(1);
    expect(r.mine).toBe("FUNNY");

    r = await setReaction(m.id, bob, "TOUCHING");
    expect(r.counts.FUNNY).toBe(0);
    expect(r.counts.TOUCHING).toBe(1);
    expect(r.total).toBe(1);

    await setReaction(m.id, carol, "TOUCHING");
    expect((await prisma.memory.findUniqueOrThrow({ where: { id: m.id } })).reactionCount).toBe(2);

    r = await removeReaction(m.id, bob);
    expect(r.total).toBe(1);
    expect(r.mine).toBeNull();
    expect((await prisma.memory.findUniqueOrThrow({ where: { id: m.id } })).reactionCount).toBe(1);
    expect(await prisma.reaction.count({ where: { memoryId: m.id } })).toBe(1);
  });

  it("cannot react to a private memory", async () => {
    const alice = await makeUser();
    const m = await makeMemory(alice, { visibility: "PRIVATE" });
    await expect(setReaction(m.id, alice, "FUNNY")).rejects.toMatchObject({ code: "NOT_PUBLIC" });
  });

  it("popular sort orders by reaction count", async () => {
    const alice = await makeUser();
    const fans = await Promise.all([makeUser(), makeUser(), makeUser()]);
    const loved = await makeMemory(alice, { title: "Loved", latitude: -40.1, longitude: 100.1 });
    await makeMemory(alice, { title: "Ignored", latitude: -40.1, longitude: 100.1 });
    for (const f of fans) await setReaction(loved.id, f, "AMAZING");
    const list = await listMemories(null, q({ bbox: "100,-41,101,-40", sort: "popular" }));
    expect(list.items[0].title).toBe("Loved");
  });
});

describe("bookmarks and reports", () => {
  it("bookmarks are per user and vanish when the story becomes private", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const m = await makeMemory(alice);
    await setBookmark(m.id, bob, true);
    await setBookmark(m.id, bob, true); // idempotent
    expect((await listBookmarks(bob)).total).toBe(1);
    expect((await getMemory(m.id, bob))!.bookmarked).toBe(true);
    await updateMemory(m.id, alice, { visibility: "PRIVATE" });
    expect((await listBookmarks(bob)).total).toBe(0);
  });

  it("reports: once per user, not on own memory, and moderators can hide/restore", async () => {
    const alice = await makeUser();
    const bob = await makeUser();
    const m = await makeMemory(alice);
    await expect(reportMemory(m.id, alice, "SPAM", null)).rejects.toMatchObject({ code: "OWN_MEMORY" });
    await reportMemory(m.id, bob, "SPAM", "buy now");
    await expect(reportMemory(m.id, bob, "SPAM", null)).rejects.toMatchObject({ status: 409 });

    const open = await listReports("OPEN");
    const report = open.find((r) => r.memory.id === m.id)!;
    expect(report.reason).toBe("SPAM");

    await resolveReport(report.id, "hide");
    expect(await getMemory(m.id, bob)).toBeNull();
    await resolveReport(report.id, "restore");
    expect(await getMemory(m.id, bob)).not.toBeNull();
  });
});

describe("map points, random story and statistics", () => {
  it("returns points and unique author counts for the bbox, including across the antimeridian", async () => {
    const a = await makeUser();
    const b = await makeUser();
    await makeMemory(a, { latitude: -17.5, longitude: 179.5 });
    await makeMemory(b, { latitude: -17.6, longitude: -179.5 });
    await makeMemory(b, { latitude: -17.7, longitude: -179.4 });
    const res = await mapPoints(null, { mode: "explore", bbox: "179,-18,-179,-17" });
    expect(res.stats.stories).toBe(3);
    expect(res.stats.authors).toBe(2);
  });

  it("filters by category and event date", async () => {
    const a = await makeUser();
    await makeMemory(a, { category: "ROMANCE", eventDate: "1999-02-14", latitude: 10.5, longitude: 10.5 });
    await makeMemory(a, { category: "FUNNY", eventDate: "2015-01-01", latitude: 10.5, longitude: 10.5 });
    const bbox = "10,10,11,11";
    expect((await mapPoints(null, { mode: "explore", bbox, categories: ["ROMANCE"] })).stats.stories).toBe(1);
    expect((await mapPoints(null, { mode: "explore", bbox, from: "2000-01-01" })).stats.stories).toBe(1);
    expect((await mapPoints(null, { mode: "explore", bbox, to: "2000-01-01" })).stats.stories).toBe(1);
  });

  it("random story is always public", async () => {
    const a = await makeUser();
    await makeMemory(a, { visibility: "PRIVATE" });
    for (let i = 0; i < 10; i++) {
      const r = await randomPublicMemory();
      const row = await prisma.memory.findUniqueOrThrow({ where: { id: r!.id } });
      expect(row.visibility).toBe("PUBLIC");
      expect(row.status).toBe("ACTIVE");
    }
  });

  it("computes personal statistics", async () => {
    const a = await makeUser();
    const m1 = await makeMemory(a, { visibility: "PRIVATE", eventDate: "2010-01-01" });
    const m2 = await makeMemory(a, { eventDate: "2012-01-01" });
    await prisma.memory.update({ where: { id: m1.id }, data: { city: "Riga", country: "Latvia", countryCode: "LV" } });
    await prisma.memory.update({ where: { id: m2.id }, data: { city: "Paris", country: "France", countryCode: "FR" } });
    const s = await userStats(a.id);
    expect(s).toMatchObject({ total: 2, public: 1, private: 1, countries: 2, cities: 2, firstEvent: "2010-01-01", lastEvent: "2012-01-01" });
  });
});
