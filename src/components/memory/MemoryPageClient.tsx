"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MemoryDTO } from "@/lib/types";
import { LazyMiniMap as MiniMap } from "@/components/map/LazyMiniMap";
import { MemoryCard } from "./MemoryCard";

export function MemoryPageClient({ memory, signedIn }: { memory: MemoryDTO; signedIn: boolean }) {
  const t = useT();
  const router = useRouter();
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
        <MemoryCard memory={memory} signedIn={signedIn} variant="page" onDeleted={() => router.push("/me")} onChange={() => router.refresh()} />
      </div>
      <aside aria-label={t("memory.page.location")} className="space-y-3">
        <MiniMap lat={memory.latitude} lng={memory.longitude} approximate={memory.locationPrecision === "APPROXIMATE" && !memory.isOwner} className="h-72 lg:h-96" label={t("memory.page.mapLabel")} />
        {memory.address && <p className="text-sm text-muted">{memory.address}</p>}
      </aside>
    </div>
  );
}
