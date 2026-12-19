"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/client";
import type { MemoryDTO } from "@/lib/types";
import { LazyMiniMap as MiniMap } from "@/components/map/LazyMiniMap";
import { MemoryForm } from "./MemoryForm";

export function EditMemoryClient({ memory, geocodingConfigured }: { memory: MemoryDTO; geocodingConfigured: boolean }) {
  const t = useT();
  const router = useRouter();
  const [location, setLocation] = useState({ lat: memory.latitude, lng: memory.longitude });
  return (
    <div className="rounded-3xl border border-line bg-surface p-5 sm:p-7">
      <MemoryForm
        mode="edit"
        initial={memory}
        location={location}
        geocodingConfigured={geocodingConfigured}
        locationPicker={<MiniMap lat={location.lat} lng={location.lng} draggable onMove={setLocation} className="h-56" label={t("memory.page.editMapLabel")} />}
        onSaved={(m) => {
          router.push(`/memories/${m.id}`);
          router.refresh();
        }}
        onCancel={() => router.back()}
      />
    </div>
  );
}
