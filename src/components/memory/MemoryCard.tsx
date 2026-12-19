"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import { placeLabel } from "@/lib/format";
import type { MemoryDTO } from "@/lib/types";
import { Avatar } from "@/components/ui/primitives";
import { IconBookmark, IconEdit, IconFlag, IconGlobe, IconLock, IconPin, IconShare, IconTrash } from "@/components/ui/icons";
import { CategoryChip } from "./CategoryChip";
import { ReactionBar } from "./ReactionBar";
import { TranslateBar, type StoryTranslation } from "./TranslateBar";
import { ReportDialog } from "./ReportDialog";

interface Props {
  memory: MemoryDTO;
  signedIn: boolean;
  variant?: "panel" | "page";
  onChange?: (m: MemoryDTO) => void;
  onDeleted?: (id: string) => void;
  onEdit?: (m: MemoryDTO) => void;
  onLocate?: (m: MemoryDTO) => void;
}

export function MemoryCard({ memory: initial, signedIn, variant = "panel", onChange, onDeleted, onEdit, onLocate }: Props) {
  const t = useT();
  const [m, setM] = useState(initial);
  const [expanded, setExpanded] = useState(variant === "page");
  const [reportOpen, setReportOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isPublic = m.visibility === "PUBLIC";
  // Requests can finish in any order (e.g. react, then save before the reaction
  // returns), so every change is merged into the latest state, not into the
  // copy captured when the handler was created.
  const latest = useRef(initial);
  const update = (patch: Partial<MemoryDTO>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setM(next);
    onChange?.(next);
  };
  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  };

  async function toggleBookmark() {
    const on = !m.bookmarked;
    update({ bookmarked: on });
    try {
      await api(`/api/memories/${m.id}/bookmark`, { method: on ? "PUT" : "DELETE" });
      flash(on ? t("memory.card.savedToCollection") : t("memory.card.removedFromSaved"));
    } catch (err) {
      update({ bookmarked: !on });
      flash(err instanceof ApiClientError ? t.message(err.message) : t("memory.card.bookmarkFailed"));
    }
  }

  async function share() {
    const url = `${window.location.origin}/memories/${m.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: m.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      flash(t("memory.card.linkCopied"));
    } catch {
      /* user cancelled */
    }
  }

  async function toggleVisibility() {
    setBusy(true);
    try {
      const res = await api<{ memory: MemoryDTO }>(`/api/memories/${m.id}`, {
        method: "PATCH",
        json: { visibility: isPublic ? "PRIVATE" : "PUBLIC" },
      });
      update(res.memory);
      flash(res.memory.visibility === "PUBLIC" ? t("memory.card.nowPublic") : t("memory.card.nowPrivate"));
    } catch (err) {
      flash(err instanceof ApiClientError ? t.message(err.message) : t("memory.card.visibilityFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(t("memory.card.deleteConfirm", { title: m.title }))) return;
    setBusy(true);
    try {
      await api(`/api/memories/${m.id}`, { method: "DELETE" });
      onDeleted?.(m.id);
    } catch (err) {
      flash(err instanceof ApiClientError ? t.message(err.message) : t("memory.card.deleteFailed"));
      setBusy(false);
    }
  }

  const [translation, setTranslation] = useState<StoryTranslation | null>(null);
  const [translationFor, setTranslationFor] = useState("");
  // Hide a translation that no longer matches the text (edited) or the interface language (switched).
  const shownTranslation = translation && translation.targetLang === t.locale && translationFor === m.title + "\n" + m.description ? translation : null;
  const shownTitle = shownTranslation?.title ?? m.title;
  const shownDescription = shownTranslation?.description ?? m.description;
  const long = shownDescription.length > 320;
  const TitleTag = variant === "page" ? "h1" : "h3";

  return (
    <article className={`${variant === "page" ? "" : "animate-rise "}space-y-3.5`} aria-labelledby={`memory-${m.id}-title`}>
      <header className="space-y-2.5">
        <div className="flex items-center gap-2.5">
          <Avatar name={m.author.displayName} url={m.author.avatarUrl} size={34} />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-medium text-ink">
              {m.author.displayName}
              {m.isOwner && <span className="ml-1.5 text-xs font-normal text-muted">{t("memory.card.you")}</span>}
            </p>
            <p className="truncate text-xs text-muted">
              @{m.author.username} · {m.publishedAt ? t("memory.card.published", { date: t.shortDate(m.publishedAt) }) : t("memory.card.written", { date: t.shortDate(m.createdAt) })}
            </p>
          </div>
          {m.isOwner && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${isPublic ? "bg-success/12 text-success" : "bg-surface-2 text-ink-soft"}`}
            >
              {isPublic ? <IconGlobe className="size-3" /> : <IconLock className="size-3" />}
              {isPublic ? t("catalog.visibility.PUBLIC") : t("catalog.visibility.PRIVATE")}
            </span>
          )}
        </div>

        <TitleTag id={`memory-${m.id}-title`} className={`font-display font-semibold leading-snug text-ink ${variant === "page" ? "text-3xl sm:text-4xl" : "text-xl"}`}>
          {variant === "panel" && isPublic ? (
            <Link href={`/memories/${m.id}`} className="hover:underline decoration-accent/50 underline-offset-4">{shownTitle}</Link>
          ) : (
            shownTitle
          )}
        </TitleTag>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
          <CategoryChip category={m.category} />
          <span>
            <span className="sr-only">{t("memory.card.happenedOn")} </span>
            <time dateTime={m.eventDate}>{t.date(m.eventDate)}</time>
          </span>
          {onLocate ? (
            <button type="button" onClick={() => onLocate(m)} className="inline-flex items-center gap-1 hover:text-ink">
              <IconPin className="size-3.5" />
              {placeLabel(m, t("common.somewhereOnEarth"))}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1"><IconPin className="size-3.5" />{placeLabel(m, t("common.somewhereOnEarth"))}</span>
          )}
          {m.locationPrecision === "APPROXIMATE" && <span title={t("memory.card.approximateTitle")}>{t("memory.card.approximateArea")}</span>}
          {m.isDemo && <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent">{t("memory.card.demoStory")}</span>}
          {m.status === "HIDDEN" && <span className="rounded-full bg-danger/10 px-2 py-0.5 font-medium text-danger">{t("memory.card.hiddenByModerators")}</span>}
        </div>
      </header>

      <div className={`prose-story text-[0.97rem] text-ink-soft ${!expanded && long ? "line-clamp-6" : ""}`} lang={shownTranslation ? t.locale : undefined}>{shownDescription}</div>
      <TranslateBar
        memory={m}
        shown={shownTranslation}
        onShow={(tr) => {
          setTranslation(tr);
          setTranslationFor(m.title + "\n" + m.description);
        }}
      />
      {long && variant === "panel" && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="text-sm font-medium text-accent hover:underline" aria-expanded={expanded}>
          {expanded ? t("memory.card.showLess") : t("memory.card.readWhole")}
        </button>
      )}

      {m.photos.length > 0 && (
        <div className={`grid gap-2 ${m.photos.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
          {m.photos.map((p, i) => (
            <a key={p.id} href={p.url} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl bg-surface-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.alt} width={p.width} height={p.height} {...(variant === "page" && i === 0 ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
                className="h-full max-h-80 w-full object-cover transition hover:scale-[1.02]" />
            </a>
          ))}
        </div>
      )}

      {isPublic && (
        <ReactionBar memoryId={m.id} reactions={m.reactions} canReact={isPublic} signedIn={signedIn} onChange={(r) => update({ reactions: r })} />
      )}

      <footer className="flex flex-wrap items-center gap-1 border-t border-line pt-2.5">
        {isPublic && (
          <button type="button" onClick={share} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-ink-soft hover:bg-surface-2 hover:text-ink">
            <IconShare className="size-4" /> {t("memory.card.share")}
          </button>
        )}
        {signedIn && isPublic && (
          <button
            type="button"
            onClick={toggleBookmark}
            aria-pressed={m.bookmarked}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-ink-soft hover:bg-surface-2 hover:text-ink"
          >
            <IconBookmark filled={m.bookmarked} className={`size-4 ${m.bookmarked ? "text-accent" : ""}`} />
            {m.bookmarked ? t("memory.card.saved") : t("memory.card.save")}
          </button>
        )}
        {m.isOwner ? (
          <>
            <button type="button" onClick={toggleVisibility} disabled={busy} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-ink-soft hover:bg-surface-2 hover:text-ink">
              {isPublic ? <IconLock className="size-4" /> : <IconGlobe className="size-4" />}
              {isPublic ? t("memory.card.makePrivate") : t("memory.card.publish")}
            </button>
            {onEdit ? (
              <button type="button" onClick={() => onEdit(m)} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-ink-soft hover:bg-surface-2 hover:text-ink">
                <IconEdit className="size-4" /> {t("common.edit")}
              </button>
            ) : (
              <Link href={`/memories/${m.id}/edit`} className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-ink-soft hover:bg-surface-2 hover:text-ink">
                <IconEdit className="size-4" /> {t("common.edit")}
              </Link>
            )}
            <button type="button" onClick={remove} disabled={busy} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-danger hover:bg-danger/10">
              <IconTrash className="size-4" /> {t("common.delete")}
            </button>
          </>
        ) : (
          signedIn &&
          isPublic && (
            <button type="button" onClick={() => setReportOpen(true)} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-ink">
              <IconFlag className="size-4" /> {t("memory.card.report")}
            </button>
          )
        )}
      </footer>
      <p aria-live="polite" className="min-h-0 text-xs text-success">{notice}</p>
      {reportOpen && <ReportDialog memoryId={m.id} open={reportOpen} onClose={() => setReportOpen(false)} />}
    </article>
  );
}
