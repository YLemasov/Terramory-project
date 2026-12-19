import type { Metadata } from "next";
import { Fragment } from "react";
import { getT } from "@/i18n/server";
import { APP_NAME, CATEGORIES, REACTIONS } from "@/lib/constants";
import { PageShell } from "@/components/layout/SiteHeader";
import { ButtonLink } from "@/components/ui/primitives";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("pages.about.metaTitle"),
    description: t("pages.about.metaDescription"),
    alternates: { canonical: "/about" },
    openGraph: {
      type: "website",
      siteName: APP_NAME,
      title: t("pages.about.ogTitle"),
      description: t("common.siteDescription"),
      url: "/about",
    },
  };
}

/** Renders a message where *text* marks emphasis. */
function emphasize(text: string, Tag: "em" | "strong") {
  return text.split(/\*([^*]+)\*/).map((part, i) => (i % 2 ? <Tag key={i}>{part}</Tag> : <Fragment key={i}>{part}</Fragment>));
}

export default async function AboutPage() {
  const t = await getT();
  return (
    <PageShell>
      <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <p className="text-sm font-medium uppercase tracking-widest text-accent">{t("pages.about.eyebrow")}</p>
        <h1 className="mt-3 font-display text-4xl font-semibold leading-tight tracking-tight text-ink sm:text-5xl">{t("common.tagline")}</h1>
        <div className="mt-8 space-y-5 text-lg leading-relaxed text-ink-soft">
          <p>{emphasize(t("pages.about.intro1"), "em")}</p>
          <p>{emphasize(t("pages.about.intro2"), "strong")}</p>
        </div>

        <h2 className="mt-12 font-display text-2xl font-semibold text-ink">{t("pages.about.privacyTitle")}</h2>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-ink-soft">
          <li>{t("pages.about.privacy1")}</li>
          <li>{emphasize(t("pages.about.privacy2"), "strong")}</li>
          <li>{t("pages.about.privacy3")}</li>
          <li>{t("pages.about.privacy4")}</li>
        </ul>

        <h2 className="mt-12 font-display text-2xl font-semibold text-ink">{t("pages.about.kindsTitle")}</h2>
        <ul className="mt-4 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <li key={c.id} className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm">
              <span className="size-2.5 rounded-full" style={{ background: c.color }} aria-hidden /> {t(`catalog.categories.${c.id}`)}
            </li>
          ))}
        </ul>

        <h2 className="mt-12 font-display text-2xl font-semibold text-ink">{t("pages.about.reactionsTitle")}</h2>
        <p className="mt-3 text-ink-soft">{t("pages.about.reactionsText")}</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {REACTIONS.map((r) => (
            <li key={r.id} className="rounded-full bg-surface-2 px-3 py-1.5 text-sm"><span aria-hidden>{r.emoji}</span> {t(`catalog.reactions.${r.id}`)}</li>
          ))}
        </ul>

        <div className="mt-14 flex flex-wrap gap-3">
          <ButtonLink href="/" size="lg">{t("common.openMap")}</ButtonLink>
          <ButtonLink href="/explore" size="lg" variant="secondary">{t("pages.about.readStories")}</ButtonLink>
        </div>

        <p className="mt-14 text-sm text-muted">{t("pages.about.credits")}</p>
      </article>
    </PageShell>
  );
}
