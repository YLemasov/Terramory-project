import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import type { Translator } from "@/i18n/translator";
import { CATEGORY_BY_ID, type CategoryId } from "@/lib/constants";
import { getCurrentUser } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { listBookmarks, timeline, userStats } from "@/lib/server/memories";
import { publicUser } from "@/lib/server/users";
import type { MemoryDTO } from "@/lib/types";
import { PageShell } from "@/components/layout/SiteHeader";
import { StoryRow } from "@/components/memory/StoryRow";
import { AccountSettings } from "@/components/profile/AccountSettings";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { ButtonLink } from "@/components/ui/primitives";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("profile.metaTitle"),
    robots: { index: false, follow: false },
  };
}

/** Labels: t(`profile.tabs.${id}`). */
const TABS = ["timeline", "public", "private", "saved", "stats", "settings"] as const;
type Tab = (typeof TABS)[number];

export default async function MePage({ searchParams }: PageProps<"/me">) {
  const session = await getCurrentUser();
  if (!session) redirect("/login?next=/me");
  const sp = await searchParams;
  const tab: Tab = TABS.find((id) => id === sp.tab) ?? "timeline";

  const [t, stats, account] = await Promise.all([
    getT(),
    userStats(session.id),
    prisma.user.findUniqueOrThrow({ where: { id: session.id }, select: { createdAt: true } }),
  ]);

  let items: MemoryDTO[] = [];
  if (tab === "timeline") items = await timeline(session);
  if (tab === "public") items = await timeline(session, "PUBLIC");
  if (tab === "private") items = await timeline(session, "PRIVATE");
  if (tab === "saved") items = (await listBookmarks(session, 1, 50)).items;

  const tiles = [
    { label: t("profile.tiles.memories"), value: stats.total },
    { label: t("profile.tiles.public"), value: stats.public },
    { label: t("profile.tiles.private"), value: stats.private },
    { label: t("profile.tiles.countries"), value: stats.countries },
    { label: t("profile.tiles.cities"), value: stats.cities },
    { label: t("profile.tiles.reactions"), value: stats.reactionsReceived },
  ];

  return (
    <PageShell>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <ProfileHeader user={publicUser(session)} joined={account.createdAt.toISOString()} />

        <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-2xl border border-line bg-surface p-4">
              <dt className="text-xs text-muted">{tile.label}</dt>
              <dd className="mt-1 font-display text-3xl font-semibold tabular-nums text-ink">{t.number(tile.value)}</dd>
            </div>
          ))}
        </dl>

        <nav aria-label={t("profile.sections")} className="mt-10 flex gap-1 overflow-x-auto border-b border-line">
          {TABS.map((id) => (
            <Link
              key={id}
              href={`/me?tab=${id}`}
              aria-current={tab === id ? "page" : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition ${tab === id ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {t(`profile.tabs.${id}`)}
            </Link>
          ))}
        </nav>

        <section className="mt-6" aria-label={t(`profile.tabs.${tab}`)}>
          {tab === "stats" ? (
            <StatsView stats={stats} t={t} />
          ) : tab === "settings" ? (
            <AccountSettings user={publicUser(session)} />
          ) : items.length === 0 ? (
            <EmptyState tab={tab} t={t} />
          ) : tab === "timeline" ? (
            <Timeline items={items} />
          ) : (
            <ul className="space-y-3">
              {items.map((m) => (
                <li key={m.id} className="relative"><StoryRow m={m} showAuthor={tab === "saved"} showVisibility={tab !== "saved"} /></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PageShell>
  );
}

function EmptyState({ tab, t }: { tab: Tab; t: Translator }) {
  const text: Record<Tab, string> = {
    timeline: t("profile.empty.timeline"),
    public: t("profile.empty.public"),
    private: t("profile.empty.private"),
    saved: t("profile.empty.saved"),
    stats: "",
    settings: "",
  };
  return (
    <div className="rounded-2xl bg-surface-2 p-10 text-center">
      <p className="text-ink-soft">{text[tab]}</p>
      <ButtonLink href="/" className="mt-4">{t("common.openMap")}</ButtonLink>
    </div>
  );
}

function Timeline({ items }: { items: MemoryDTO[] }) {
  const byYear = new Map<string, MemoryDTO[]>();
  for (const m of items) {
    const y = m.eventDate.slice(0, 4);
    byYear.set(y, [...(byYear.get(y) ?? []), m]);
  }
  return (
    <ol className="space-y-10">
      {[...byYear.entries()].map(([year, list]) => (
        <li key={year} className="grid gap-4 sm:grid-cols-[88px_minmax(0,1fr)]">
          <h2 className="font-display text-3xl font-semibold text-accent sm:sticky sm:top-24 sm:self-start">{year}</h2>
          <ol className="relative space-y-3 border-l-2 border-line pl-5">
            {list.map((m) => (
              <li key={m.id} className="relative">
                <span aria-hidden className="absolute -left-[27px] top-6 size-3 rounded-full border-2 border-bg" style={{ background: CATEGORY_BY_ID[m.category as CategoryId]?.color ?? "var(--muted)" }} />
                <StoryRow m={m} showAuthor={false} showVisibility />
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

/** Single-series horizontal bars; values are always printed as text (no colour-only encoding). */
function Bars({ title, rows, t }: { title: string; rows: { label: string; value: number }[]; t: Translator }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className="rounded-2xl border border-line bg-surface p-5">
      <figcaption className="mb-4 text-sm font-semibold text-ink">{title}</figcaption>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{t("profile.stats.noData")}</p>
      ) : (
        <table className="w-full border-separate border-spacing-y-1.5 text-sm">
          <thead className="sr-only"><tr><th>{t("profile.stats.item")}</th><th>{t("profile.stats.count")}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} title={`${r.label}: ${t.number(r.value)}`}>
                <th scope="row" className="w-28 pr-3 text-left font-normal text-ink-soft">{r.label}</th>
                <td>
                  <div className="flex items-center gap-2">
                    <div className="h-3 flex-1">
                      <div className="h-full rounded-r bg-accent" style={{ width: `${(r.value / max) * 100}%`, minWidth: 3 }} />
                    </div>
                    <span className="w-6 text-right tabular-nums text-ink">{t.number(r.value)}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}

function StatsView({ stats, t }: { stats: Awaited<ReturnType<typeof userStats>>; t: Translator }) {
  const cats = Object.entries(stats.byCategory)
    .map(([id, value]) => ({ label: id in CATEGORY_BY_ID ? t(`catalog.categories.${id as CategoryId}`) : id, value }))
    .sort((a, b) => b.value - a.value);
  const years = Object.entries(stats.byYear)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Bars title={t("profile.stats.byCategory")} rows={cats} t={t} />
      <Bars title={t("profile.stats.byYear")} rows={years} t={t} />
      <div className="rounded-2xl border border-line bg-surface p-5 md:col-span-2">
        <h2 className="mb-3 text-sm font-semibold text-ink">{t("profile.stats.countriesTitle", { count: t.number(stats.countries) })}</h2>
        {stats.countryList.length ? (
          <ul className="flex flex-wrap gap-2">
            {stats.countryList.map((c) => (
              <li key={c.code} className="rounded-full bg-surface-2 px-3 py-1 text-sm text-ink-soft">{c.name}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t("profile.stats.countriesEmpty")}</p>
        )}
        {stats.firstEvent && (
          <p className="mt-4 text-sm text-muted">{t("profile.stats.span", { from: t.date(stats.firstEvent), to: t.date(stats.lastEvent ?? stats.firstEvent) })}</p>
        )}
      </div>
    </div>
  );
}
