import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/server/auth";
import { listReports } from "@/lib/server/moderation";
import { PageShell } from "@/components/layout/SiteHeader";
import { ReportActions } from "@/components/profile/ReportActions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("nav.moderation"), robots: { index: false, follow: false } };
}

const STATUSES = ["OPEN", "ACTIONED", "DISMISSED"] as const;

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin/reports");
  if (user.role !== "ADMIN") notFound();
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status) ?? "OPEN";
  const [reports, t] = await Promise.all([listReports(status), getT()]);

  return (
    <PageShell>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-semibold">{t("admin.title")}</h1>
        <nav aria-label={t("admin.statusNav")} className="mt-6 flex gap-2">
          {STATUSES.map((s) => (
            <Link key={s} href={`/admin/reports?status=${s}`} aria-current={s === status ? "page" : undefined} className={`rounded-full px-3 py-1.5 text-sm ${s === status ? "bg-ink text-bg" : "bg-surface-2 text-ink-soft"}`}>
              {t(`admin.statuses.${s}`)}
            </Link>
          ))}
        </nav>
        {reports.length === 0 ? (
          <p className="mt-8 rounded-2xl bg-surface-2 p-8 text-center text-muted">{t("admin.empty")}</p>
        ) : (
          <ul className="mt-6 space-y-3">
            {reports.map((r) => (
              <li key={r.id} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="rounded-full bg-danger/10 px-2 py-0.5 font-medium text-danger">{t.dynamic(`catalog.reportReasons.${r.reason}`)}</span>
                  <span>{t("admin.reportedBy", { user: r.reporter, date: t.shortDate(r.createdAt) })}</span>
                  {r.memory.status === "HIDDEN" && <span className="font-medium text-danger">{t("admin.storyHidden")}</span>}
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold">
                    <Link href={`/memories/${r.memory.id}`} className="hover:underline">{r.memory.title}</Link>
                  </h2>
                  <p className="text-xs text-muted">{t("admin.byAuthor", { author: r.memory.author })}</p>
                  <p className="mt-2 line-clamp-3 text-sm text-ink-soft">{r.memory.excerpt}</p>
                </div>
                {r.details && <blockquote className="border-l-2 border-line pl-3 text-sm italic text-ink-soft">{r.details}</blockquote>}
                {status === "OPEN" || r.memory.status === "HIDDEN" ? <ReportActions reportId={r.id} memoryStatus={r.memory.status} /> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </PageShell>
  );
}
