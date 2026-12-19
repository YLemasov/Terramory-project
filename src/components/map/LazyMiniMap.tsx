"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import type { MiniMap as MiniMapType } from "./MiniMap";

/**
 * The MapLibre bundle is large (~1 MB). On story and edit pages the map is
 * secondary to the text, so it is only downloaded once its box scrolls near
 * the viewport (on phones it sits below the story), and the box keeps its
 * final size while loading (no layout shift).
 */
const DynamicMiniMap = dynamic(() => import("./MiniMap").then((m) => m.MiniMap), {
  ssr: false,
  loading: () => <Placeholder />,
});

function Placeholder() {
  return <div className="size-full animate-pulse rounded-2xl border border-line bg-surface-2" aria-hidden="true" />;
}

export function LazyMiniMap({ className = "h-64", ...props }: ComponentProps<typeof MiniMapType>) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      queueMicrotask(() => setVisible(true));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={box} className={className}>
      {visible ? <DynamicMiniMap {...props} className="h-full" /> : <Placeholder />}
    </div>
  );
}
