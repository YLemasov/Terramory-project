import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/server/auth";
import { AuthForm } from "@/components/auth/AuthForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("nav.signIn"),
    description: t("auth.login.metaDescription"),
    robots: { index: false, follow: true },
  };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect("/");
  const t = await getT();
  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-ink">{t("auth.login.title")}</h1>
      <p className="mb-8 mt-2 text-muted">{t("auth.login.subtitle")}</p>
      <AuthForm mode="login" next={typeof next === "string" ? next : undefined} />
      <p className="mt-8 rounded-xl bg-surface-2 p-3 text-xs text-muted">
        {t("auth.login.demoAccount")} <code className="text-ink-soft">demo@terramory.local</code> / <code className="text-ink-soft">demo-password-123</code> {t("auth.login.demoNote")}
      </p>
    </>
  );
}
