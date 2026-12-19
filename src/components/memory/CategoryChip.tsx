"use client";

import { useT } from "@/i18n/client";
import { CATEGORY_BY_ID, type CategoryId } from "@/lib/constants";

export function CategoryChip({ category, size = "sm" }: { category: string; size?: "sm" | "xs" }) {
  const t = useT();
  const c = CATEGORY_BY_ID[category as CategoryId] ?? CATEGORY_BY_ID.OTHER;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 font-medium text-ink-soft ${size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"}`}
    >
      <span className="size-2 rounded-full" style={{ background: c.color }} aria-hidden />
      {t(`catalog.categories.${c.id}`)}
    </span>
  );
}
