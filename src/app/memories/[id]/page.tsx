import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { APP_NAME } from "@/lib/constants";
import { getT } from "@/i18n/server";
import { placeLabel } from "@/lib/format";
import { siteUrl } from "@/lib/site";
import { excerpt, loadMemoryForPage } from "@/lib/server/memory-page";
import { PageShell } from "@/components/layout/SiteHeader";
import { MemoryPageClient } from "@/components/memory/MemoryPageClient";
import { IconArrowLeft } from "@/components/ui/icons";

export async function generateMetadata({ params }: PageProps<"/memories/[id]">): Promise<Metadata> {
  const { id } = await params;
  const [{ memory }, t] = await Promise.all([loadMemoryForPage(id), getT()]);
  if (!memory) return { title: t("memory.page.notFound"), robots: { index: false, follow: false } };
  const isPublic = memory.visibility === "PUBLIC" && memory.status === "ACTIVE";
  const description = excerpt(`${placeLabel(memory, t("common.somewhereOnEarth"))} · ${t.date(memory.eventDate)} — ${memory.description}`);
  return {
    title: memory.title,
    description,
    alternates: { canonical: `/memories/${memory.id}` },
    robots: isPublic ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: {
      type: "article",
      title: memory.title,
      description,
      url: `/memories/${memory.id}`,
      siteName: APP_NAME,
      publishedTime: memory.publishedAt ?? undefined,
      authors: [memory.author.displayName],
      images: isPublic && memory.photos[0] ? [{ url: memory.photos[0].url, width: memory.photos[0].width, height: memory.photos[0].height, alt: memory.photos[0].alt }] : undefined,
    },
  };
}

export default async function MemoryPage({ params }: PageProps<"/memories/[id]">) {
  const { id } = await params;
  const [{ viewer, memory }, t] = await Promise.all([loadMemoryForPage(id), getT()]);
  // Private memories of other users are indistinguishable from missing ones.
  if (!memory) notFound();

  const isPublic = memory.visibility === "PUBLIC";
  const jsonLd = isPublic
    ? {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: memory.title,
        datePublished: memory.publishedAt,
        dateModified: memory.updatedAt,
        author: { "@type": "Person", name: memory.author.displayName },
        contentLocation: { "@type": "Place", name: placeLabel(memory, t("common.somewhereOnEarth")), geo: { "@type": "GeoCoordinates", latitude: memory.latitude, longitude: memory.longitude } },
        url: `${siteUrl()}/memories/${memory.id}`,
      }
    : null;

  return (
    <PageShell>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label={t("memory.page.breadcrumb")} className="mb-6">
          <Link href={`/?memory=${memory.id}`} className="inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
            <IconArrowLeft className="size-4" /> {t("memory.page.viewOnMap")}
          </Link>
        </nav>
        {!isPublic && (
          <p className="mb-6 rounded-xl border border-line bg-surface-2 px-4 py-3 text-sm text-ink-soft">
            {t("memory.page.privateNotice")}
          </p>
        )}
        <MemoryPageClient memory={memory} signedIn={Boolean(viewer)} />
      </div>
    </PageShell>
  );
}
