"use client";

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import { SORTS, type MapMode, type SortId } from "@/lib/constants";
import type { MemoryDTO } from "@/lib/types";
import { MemoryCard } from "@/components/memory/MemoryCard";
import { Alert, Button, Spinner } from "@/components/ui/primitives";

export interface StoriesQuery {
  mode: MapMode;
  ids?: string[];
  bbox?: string;
  categories?: string[];
  from?: string;
  to?: string;
}

interface Page {
  items: MemoryDTO[];
  total: number;
  page: number;
  totalPages: number;
}

/** Fetches and renders a sortable, paginated list of memories. */
export function StoriesPanelBody({
  query,
  signedIn,
  onEdit,
  onLocate,
  onDeleted,
  onChanged,
  onTotal,
}: {
  query: StoriesQuery;
  signedIn: boolean;
  onEdit: (m: MemoryDTO) => void;
  onLocate: (m: MemoryDTO) => void;
  onDeleted: (id: string) => void;
  onChanged: () => void;
  onTotal?: (n: number) => void;
}) {
  const t = useT();
  const [sort, setSort] = useState<SortId>("newest");
  const [items, setItems] = useState<MemoryDTO[]>([]);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<{ total: number; totalPages: number }>({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(query);

  const load = useCallback(
    async (p: number, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ mode: query.mode, sort, page: String(p), pageSize: "20" });
      if (query.ids?.length) params.set("ids", query.ids.join(","));
      if (query.bbox) params.set("bbox", query.bbox);
      if (query.categories?.length) params.set("categories", query.categories.join(","));
      if (query.from) params.set("from", query.from);
      if (query.to) params.set("to", query.to);
      try {
        const res = await api<Page>(`/api/memories?${params}`, { signal });
        setItems((prev) => (p === 1 ? res.items : [...prev, ...res.items]));
        setMeta({ total: res.total, totalPages: res.totalPages });
        setPage(p);
        onTotal?.(res.total);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError(err instanceof ApiClientError ? t.message(err.message) : t("map.stories.loadFailed"));
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, sort],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    // Deferred so the effect itself does not set state synchronously.
    void Promise.resolve().then(() => load(1, ctrl.signal));
    return () => ctrl.abort();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted" aria-live="polite">
          {loading && items.length === 0 ? t("common.loading") : t.plural("map.app.storyCount", meta.total)}
        </p>
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <span>{t("map.stories.sort")}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortId)} className="h-8 rounded-full border border-line bg-surface px-2.5 text-sm text-ink">
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {t(`catalog.sorts.${s.id}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <Alert>{error}</Alert>}
      {!loading && !error && items.length === 0 && (
        <p className="rounded-2xl bg-surface-2 p-5 text-center text-sm text-muted">{t("map.stories.empty")}</p>
      )}
      <ol className="space-y-7">
        {items.map((m) => (
          <li key={m.id} className="border-b border-line pb-6 last:border-0">
            <MemoryCard
              memory={m}
              signedIn={signedIn}
              onEdit={onEdit}
              onLocate={onLocate}
              onChange={(next) => {
                setItems((list) => list.map((x) => (x.id === next.id ? next : x)));
                if (next.visibility !== m.visibility) onChanged();
              }}
              onDeleted={(id) => {
                setItems((list) => list.filter((x) => x.id !== id));
                setMeta((mt) => ({ ...mt, total: mt.total - 1 }));
                onDeleted(id);
              }}
            />
          </li>
        ))}
      </ol>
      {loading && items.length > 0 && (
        <div className="flex justify-center py-2"><Spinner className="size-5 text-muted" /></div>
      )}
      {!loading && page < meta.totalPages && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => load(page + 1)}>{t("map.stories.loadMore")}</Button>
        </div>
      )}
    </div>
  );
}
