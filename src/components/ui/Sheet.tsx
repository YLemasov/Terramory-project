"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { IconClose } from "./icons";

/**
 * Responsive panel: a floating side panel on desktop, a draggable-height
 * bottom sheet on phones. Escape closes it; focus moves to its heading.
 */
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  actions,
  id,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
  id: string;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside
      aria-labelledby={`${id}-heading`}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-3xl border border-line bg-surface shadow-float animate-rise transition-[height] duration-300
        ${expanded ? "h-[90dvh]" : "h-[55dvh]"}
        md:absolute md:inset-x-auto md:bottom-4 md:right-4 md:top-4 md:h-auto md:w-[420px] md:rounded-3xl`}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-label={expanded ? t("map.sheet.shrink") : t("map.sheet.expand")}
        className="mx-auto mt-2 h-5 w-16 shrink-0 rounded-full md:hidden"
      >
        <span className="mx-auto block h-1.5 w-10 rounded-full bg-surface-3" />
      </button>
      <header className="flex items-start gap-3 px-5 pb-3 pt-2 md:pt-5">
        <div className="min-w-0 flex-1">
          <h2 ref={headingRef} id={`${id}-heading`} tabIndex={-1} className="font-display text-xl font-semibold leading-tight text-ink focus:outline-none">
            {title}
          </h2>
          {subtitle && <div className="mt-0.5 text-sm text-muted">{subtitle}</div>}
        </div>
        {actions}
        <button type="button" onClick={onClose} aria-label={t("map.sheet.close")} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-surface-2">
          <IconClose className="size-5" />
        </button>
      </header>
      <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-5 pb-6">{children}</div>
    </aside>
  );
}
