import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { getCurrentUser } from "@/lib/server/auth";
import { AuthForm } from "@/components/auth/AuthForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("auth.register.metaTitle"),
    description: t("auth.register.metaDescription"),
    robots: { index: false, follow: true },
  };
}

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect("/");
  const t = await getT();
  return (
    <>
      <h1 className="font-display text-3xl font-semibold text-ink">{t("auth.register.title")}</h1>
      <p className="mb-8 mt-2 text-muted">{t("auth.register.subtitle")}</p>
      <AuthForm mode="register" next={typeof next === "string" ? next : undefined} />
    </>
  );
}
