import type { Metadata } from "next";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { APP_NAME, CATEGORIES, SORTS } from "@/lib/constants";
import { listQuerySchema } from "@/lib/validation";
import { getCurrentUser } from "@/lib/server/auth";
import { listMemories } from "@/lib/server/memories";
import { PageShell } from "@/components/layout/SiteHeader";
import { StoryRow } from "@/components/memory/StoryRow";
import { buttonClass, inputClass } from "@/components/ui/primitives";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("pages.explore.metaTitle"),
    description: t("pages.explore.metaDescription"),
    alternates: { canonical: "/explore" },
    openGraph: {
      type: "website",
      siteName: APP_NAME,
      title: `${t("pages.explore.metaTitle")} · ${APP_NAME}`,
      description: t("pages.explore.metaDescription"),
      url: "/explore",
    },
  };
}

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const sp = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const parsed = listQuerySchema.safeParse({
    mode: "explore",
    categories: str(sp.category),
    sort: str(sp.sort),
    q: str(sp.q),
    from: str(sp.from),
    to: str(sp.to),
    page: str(sp.page),
    pageSize: "12",
  });
  const query = parsed.success ? parsed.data : listQuerySchema.parse({ mode: "explore", pageSize: "12" });
  const [viewer, t] = await Promise.all([getCurrentUser(), getT()]);
  const result = await listMemories(viewer, query);

  const pageHref = (page: number) => {
    const p = new URLSearchParams();
    if (query.categories.length) p.set("category", query.categories.join(","));
    if (query.sort !== "newest") p.set("sort", query.sort);
    if (query.q) p.set("q", query.q);
    if (query.from) p.set("from", query.from);
    if (query.to) p.set("to", query.to);
    if (page > 1) p.set("page", String(page));
    const s = p.toString();
    return `/explore${s ? `?${s}` : ""}`;
  };

  return (
    <PageShell>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <header className="mb-8 max-w-2xl">
          <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">{t("pages.explore.title")}</h1>
          <p className="mt-3 text-ink-soft">
            {t("pages.explore.intro")} <Link href="/" className="font-medium text-accent underline">{t("common.openMap")}</Link>.
          </p>
        </header>

        <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
          <form method="get" action="/explore" className="space-y-5 self-start rounded-2xl border border-line bg-surface p-5 lg:sticky lg:top-24" aria-label={t("pages.explore.filterLabel")}>
            <div className="space-y-1.5">
              <label htmlFor="q" className="text-sm font-medium text-ink-soft">{t("pages.explore.keyword")}</label>
              <input id="q" name="q" defaultValue={query.q ?? ""} className={inputClass} placeholder={t("pages.explore.keywordPlaceholder")} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="category" className="text-sm font-medium text-ink-soft">{t("pages.explore.category")}</label>
              <select id="category" name="category" defaultValue={query.categories[0] ?? ""} className={inputClass}>
                <option value="">{t("pages.explore.allCategories")}</option>
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(`catalog.categories.${c.id}`)}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label htmlFor="from" className="text-sm font-medium text-ink-soft">{t("pages.explore.from")}</label>
                <input id="from" name="from" type="date" defaultValue={query.from ?? ""} className={`${inputClass} px-2 text-sm`} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="to" className="text-sm font-medium text-ink-soft">{t("pages.explore.to")}</label>
                <input id="to" name="to" type="date" defaultValue={query.to ?? ""} className={`${inputClass} px-2 text-sm`} />
              </div>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="sort" className="text-sm font-medium text-ink-soft">{t("pages.explore.sortBy")}</label>
              <select id="sort" name="sort" defaultValue={query.sort} className={inputClass}>
                {SORTS.map((s) => <option key={s.id} value={s.id}>{t(`catalog.sorts.${s.id}`)}</option>)}
              </select>
            </div>
            <div className="flex gap-2">
              <button type="submit" className={buttonClass("primary", "md", "flex-1")}>{t("pages.explore.apply")}</button>
              <Link href="/explore" className={buttonClass("ghost", "md")}>{t("pages.explore.reset")}</Link>
            </div>
          </form>

          <section aria-labelledby="results-heading">
            <h2 id="results-heading" className="mb-4 text-sm text-muted" aria-live="polite">
              {t.plural("pages.explore.found", result.total)}
            </h2>
            {result.items.length === 0 ? (
              <p className="rounded-2xl bg-surface-2 p-8 text-center text-muted">{t("pages.explore.noResults")}</p>
            ) : (
              <ul className="space-y-3">
                {result.items.map((m) => (
                  <li key={m.id} className="relative"><StoryRow m={m} /></li>
                ))}
              </ul>
            )}
            {result.totalPages > 1 && (
              <nav aria-label={t("pages.explore.pagination")} className="mt-8 flex items-center justify-between">
                {result.page > 1 ? <Link href={pageHref(result.page - 1)} className={buttonClass("secondary")} rel="prev">{t("pages.explore.newer")}</Link> : <span />}
                <span className="text-sm text-muted">{t("pages.explore.pageOf", { page: t.number(result.page), total: t.number(result.totalPages) })}</span>
                {result.page < result.totalPages ? <Link href={pageHref(result.page + 1)} className={buttonClass("secondary")} rel="next">{t("pages.explore.older")}</Link> : <span />}
              </nav>
            )}
          </section>
        </div>
      </div>
    </PageShell>
  );
}
