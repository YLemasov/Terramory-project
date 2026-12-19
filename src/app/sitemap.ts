import type { MetadataRoute } from "next";
import { prisma } from "@/lib/server/db";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

/** Public pages + every public, non-hidden memory. Private content is never listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const memories = await prisma.memory.findMany({
    where: { visibility: "PUBLIC", status: "ACTIVE" },
    select: { id: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
    take: 45000,
  });
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/explore`, changeFrequency: "daily", priority: 0.8 },
    { url: `${base}/about`, changeFrequency: "monthly", priority: 0.5 },
    ...memories.map((m) => ({ url: `${base}/memories/${m.id}`, lastModified: m.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
