import "server-only";
import { cache } from "react";
import { getCurrentUser } from "./auth";
import { getMemory } from "./memories";

/** Memoised per request so generateMetadata and the page share one query. */
export const loadMemoryForPage = cache(async (id: string) => {
  const viewer = await getCurrentUser();
  const memory = /^[a-z0-9]{10,40}$/i.test(id) ? await getMemory(id, viewer) : null;
  return { viewer, memory };
});

export function excerpt(text: string, max = 160) {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}
