"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import { REACTIONS, type ReactionType } from "@/lib/constants";
import type { ReactionSummary } from "@/lib/types";

export function ReactionBar({
  memoryId,
  reactions,
  canReact,
  signedIn,
  onChange,
}: {
  memoryId: string;
  reactions: ReactionSummary;
  canReact: boolean;
  signedIn: boolean;
  onChange: (r: ReactionSummary) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(type: ReactionType) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const removing = reactions.mine === type;
    // Optimistic update
    const counts = { ...reactions.counts };
    if (reactions.mine) counts[reactions.mine] = Math.max(0, counts[reactions.mine] - 1);
    if (!removing) counts[type] += 1;
    const optimistic = { counts, total: Object.values(counts).reduce((a, b) => a + b, 0), mine: removing ? null : type };
    const previous = reactions;
    onChange(optimistic);
    try {
      const res = removing
        ? await api<{ reactions: ReactionSummary }>(`/api/memories/${memoryId}/reaction`, { method: "DELETE" })
        : await api<{ reactions: ReactionSummary }>(`/api/memories/${memoryId}/reaction`, { method: "PUT", json: { type } });
      onChange(res.reactions);
    } catch (err) {
      onChange(previous);
      setError(err instanceof ApiClientError ? t.message(err.message) : t("memory.reactions.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <ul className="flex flex-wrap gap-1.5" aria-label={t("memory.reactions.label")}>
        {REACTIONS.map((r) => {
          const count = reactions.counts[r.id] ?? 0;
          const active = reactions.mine === r.id;
          const name = t(`catalog.reactions.${r.id}`);
          const label = t(active ? "memory.reactions.countMine" : "memory.reactions.count", { name, count: t.number(count) });
          const cls = `inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-sm transition ${
            active ? "border-accent bg-accent-soft text-ink" : "border-line bg-surface hover:bg-surface-2 text-ink-soft"
          }`;
          return (
            <li key={r.id}>
              {canReact && signedIn ? (
                <button type="button" className={cls} aria-pressed={active} aria-label={label} title={name} onClick={() => toggle(r.id)} disabled={busy}>
                  <span aria-hidden>{r.emoji}</span>
                  <span className="tabular-nums">{count}</span>
                </button>
              ) : canReact ? (
                <Link href="/login" className={cls} aria-label={t("memory.reactions.signInToReact", { label })} title={t("memory.reactions.signInTitle", { name })}>
                  <span aria-hidden>{r.emoji}</span>
                  <span className="tabular-nums">{count}</span>
                </Link>
              ) : (
                <span className={`${cls} opacity-70`} aria-label={label}>
                  <span aria-hidden>{r.emoji}</span>
                  <span className="tabular-nums">{count}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="mt-1.5 text-xs text-danger" role="alert">{error}</p>}
    </div>
  );
}
