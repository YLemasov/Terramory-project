import Link from "next/link";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/server/auth";
import { publicUser } from "@/lib/server/users";
import { Logo } from "@/components/ui/icons";
import { Avatar, ButtonLink } from "@/components/ui/primitives";
import { ThemeToggle } from "@/components/ui/theme";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { SignOutButton } from "@/components/auth/SignOutButton";

export async function SiteHeader() {
  const [session, t] = await Promise.all([getCurrentUser(), getT()]);
  const user = session ? publicUser(session) : null;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
        <Link href="/" aria-label={t("nav.homeLabel")}>
          {/* On narrow phones only the pin is shown, so the language, theme and account buttons fit. */}
          <Logo wordClassName="hidden min-[440px]:inline" />
        </Link>
        <nav aria-label={t("nav.mainNav")} className="ml-2 hidden items-center gap-1 text-sm sm:flex">
          <Link href="/" className="rounded-full px-3 py-1.5 text-ink-soft hover:bg-surface-2 hover:text-ink">{t("nav.map")}</Link>
          <Link href="/explore" className="rounded-full px-3 py-1.5 text-ink-soft hover:bg-surface-2 hover:text-ink">{t("nav.stories")}</Link>
          <Link href="/about" className="rounded-full px-3 py-1.5 text-ink-soft hover:bg-surface-2 hover:text-ink">{t("nav.about")}</Link>
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <LanguageSwitcher />
          <ThemeToggle />
          {user ? (
            <>
              {user.role === "ADMIN" && (
                <Link href="/admin/reports" className="hidden rounded-full px-3 py-1.5 text-sm text-ink-soft hover:bg-surface-2 sm:block">{t("nav.moderation")}</Link>
              )}
              <Link href="/me" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm hover:bg-surface-2">
                <Avatar name={user.displayName} url={user.avatarUrl} size={30} />
                <span className="hidden max-w-[10rem] truncate sm:inline">{user.displayName}</span>
              </Link>
              <SignOutButton />
            </>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost" size="sm">{t("nav.signIn")}</ButtonLink>
              <ButtonLink href="/register" size="sm">{t("nav.join")}</ButtonLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export async function SiteFooter() {
  const t = await getT();
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>{t("nav.footerTagline")}</p>
        <p>
          {t("nav.mapCredit")} <a className="underline" href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>,{" "}
          <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">{t("nav.osmContributors")}</a> · {t("nav.geocodingBy")}{" "}
          <a className="underline" href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a> /{" "}
          <a className="underline" href="https://photon.komoot.io/" target="_blank" rel="noopener">Photon</a>
        </p>
      </div>
    </footer>
  );
}

export async function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
