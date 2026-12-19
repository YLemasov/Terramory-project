import Link from "next/link";
import { getT } from "@/i18n/server";
import { Logo } from "@/components/ui/icons";
import { ThemeToggle } from "@/components/ui/theme";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { BackButton } from "@/components/auth/BackButton";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getT();
  return (
    <div className="grid min-h-dvh md:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-surface-2 md:block">
        <svg aria-hidden="true" className="absolute inset-0 size-full text-line" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice">
          {Array.from({ length: 14 }).map((_, i) => (
            <path key={i} d={`M-50 ${80 + i * 55} C 150 ${40 + i * 55}, 350 ${140 + i * 55}, 650 ${70 + i * 55}`} fill="none" stroke="currentColor" strokeWidth="1.2" />
          ))}
          {[
            [140, 220], [380, 300], [260, 470], [460, 560], [190, 640],
          ].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <circle r="18" fill="var(--accent)" opacity="0.15" />
              <circle r="7" fill="var(--accent)" stroke="var(--surface)" strokeWidth="3" />
            </g>
          ))}
        </svg>
        <div className="relative flex h-full flex-col justify-between p-10">
          <Link href="/" className="pointer-events-auto" aria-label={t("nav.homeLabel")}><Logo /></Link>
          <blockquote className="max-w-md">
            <p className="font-display text-4xl font-medium leading-tight text-ink">&ldquo;{t("common.tagline")}&rdquo;</p>
          </blockquote>
        </div>
      </section>
      <main id="main" className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BackButton className="-ml-2" />
            <Link href="/" className="md:hidden" aria-label={t("nav.homeLabel")}><Logo withWord={false} /></Link>
          </div>
          <div className="flex items-center gap-1.5">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
