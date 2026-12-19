"use client";

import { useT } from "@/i18n/client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useT();
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="font-display text-3xl font-semibold">{t("common.somethingWentWrong")}</h1>
      <p className="mt-3 text-ink-soft">{t("pages.error.text")}</p>
      <button type="button" onClick={reset} className="mt-8 rounded-full bg-accent px-5 py-2.5 font-medium text-accent-ink">{t("common.tryAgain")}</button>
    </main>
  );
}
