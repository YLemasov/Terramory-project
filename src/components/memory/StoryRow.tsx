import Link from "next/link";
import { getT } from "@/i18n/server";
import { REACTIONS } from "@/lib/constants";
import { placeLabel } from "@/lib/format";
import type { MemoryDTO } from "@/lib/types";
import { Avatar } from "@/components/ui/primitives";
import { IconGlobe, IconLock } from "@/components/ui/icons";
import { CategoryChip } from "./CategoryChip";

/** Compact, fully server-rendered story summary (used by list views). */
export async function StoryRow({ m, showAuthor = true, showVisibility = false }: { m: MemoryDTO; showAuthor?: boolean; showVisibility?: boolean }) {
  const t = await getT();
  const top = REACTIONS.filter((r) => m.reactions.counts[r.id] > 0).sort((a, b) => m.reactions.counts[b.id] - m.reactions.counts[a.id]).slice(0, 3);
  return (
    <article className="group flex gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-surface-3 hover:shadow-float sm:p-5">
      {m.photos[0] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={m.photos[0].url} alt={m.photos[0].alt} loading="lazy" className="hidden size-24 shrink-0 rounded-xl object-cover sm:block" />
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <CategoryChip category={m.category} size="xs" />
          <time dateTime={m.eventDate}>{t.date(m.eventDate)}</time>
          <span>· {placeLabel(m, t("common.somewhereOnEarth"))}</span>
          {m.isDemo && <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent">{t("memory.row.demo")}</span>}
          {showVisibility && (
            <span className="inline-flex items-center gap-1">
              {m.visibility === "PUBLIC" ? <IconGlobe className="size-3" /> : <IconLock className="size-3" />}
              {m.visibility === "PUBLIC" ? t("catalog.visibility.PUBLIC") : t("catalog.visibility.PRIVATE")}
            </span>
          )}
        </div>
        <h3 className="font-display text-lg font-semibold leading-snug text-ink">
          <Link href={`/memories/${m.id}`} className="after:absolute after:inset-0 group-hover:underline decoration-accent/50 underline-offset-4 [position:static]">
            {m.title}
          </Link>
        </h3>
        <p className="line-clamp-2 text-sm text-ink-soft">{m.description}</p>
        <div className="flex items-center gap-3 text-xs text-muted">
          {showAuthor && (
            <span className="flex items-center gap-1.5">
              <Avatar name={m.author.displayName} url={m.author.avatarUrl} size={20} />
              {m.author.displayName}
            </span>
          )}
          {m.reactions.total > 0 && (
            <span aria-label={t.plural("memory.row.reactionCount", m.reactions.total)}>
              <span aria-hidden>{top.map((r) => r.emoji).join("")}</span> {m.reactions.total}
            </span>
          )}
          {m.photos.length > 0 && <span>{t.plural("memory.row.photoCount", m.photos.length)}</span>}
        </div>
      </div>
    </article>
  );
}
