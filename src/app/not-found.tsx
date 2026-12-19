import { getT } from "@/i18n/server";
import { PageShell } from "@/components/layout/SiteHeader";
import { ButtonLink } from "@/components/ui/primitives";

export default async function NotFound() {
  const t = await getT();
  return (
    <PageShell>
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="font-display text-7xl font-semibold text-accent">404</p>
        <h1 className="mt-4 font-display text-3xl font-semibold">{t("pages.notFound.title")}</h1>
        <p className="mt-3 text-ink-soft">{t("pages.notFound.text")}</p>
        <ButtonLink href="/" className="mt-8">{t("pages.notFound.backToMap")}</ButtonLink>
      </div>
    </PageShell>
  );
}
