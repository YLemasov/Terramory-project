import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { isGeocodingConfigured } from "@/lib/server/geocoding";
import { loadMemoryForPage } from "@/lib/server/memory-page";
import { PageShell } from "@/components/layout/SiteHeader";
import { EditMemoryClient } from "@/components/memory/EditMemoryClient";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("memory.page.editTitle"), robots: { index: false, follow: false } };
}

export default async function EditMemoryPage({ params }: PageProps<"/memories/[id]/edit">) {
  const { id } = await params;
  const { viewer, memory } = await loadMemoryForPage(id);
  if (!viewer) redirect(`/login?next=/memories/${id}/edit`);
  if (!memory || !memory.isOwner) notFound();
  const t = await getT();
  return (
    <PageShell>
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        <h1 className="mb-6 font-display text-3xl font-semibold">{t("memory.page.editTitle")}</h1>
        <EditMemoryClient memory={memory} geocodingConfigured={isGeocodingConfigured()} />
      </div>
    </PageShell>
  );
}
