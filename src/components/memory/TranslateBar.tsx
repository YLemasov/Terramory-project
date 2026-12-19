"use client";

import { useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import { guessLanguage } from "@/lib/language-guess";

export interface StoryTranslation {
  title: string;
  description: string;
  sourceLang: string | null;
  targetLang: string;
  sameLanguage: boolean;
  provider: { name: string; url: string };
}

/**
 * "Translate" control under a story. The translation is fetched from our own
 * server (/api/memories/:id/translate), which calls DeepL or MyMemory.
 * `onShow` receives the translated text to display, or null for the original.
 */
export function TranslateBar({
  memory,
  shown,
  onShow,
}: {
  memory: { id: string; title: string; description: string };
  shown: StoryTranslation | null;
  onShow: (translation: StoryTranslation | null) => void;
}) {
  const t = useT();
  const [state, setState] = useState<{ status: "idle" | "loading" | "error"; error?: string; result?: StoryTranslation; forText?: string }>({ status: "idle" });
  const textKey = memory.title + "\n" + memory.description;
  // A stored result is valid only for the current text and interface language.
  const result = state.result && state.forText === textKey && state.result.targetLang === t.locale ? state.result : undefined;

  const guess = guessLanguage(memory.title + ". " + memory.description);
  if (guess === t.locale && !result) return null;

  const languageName = (code: string | null) => {
    if (!code) return "?";
    try {
      return new Intl.DisplayNames([t.intl], { type: "language" }).of(code) ?? code;
    } catch {
      return code;
    }
  };

  async function translate() {
    if (result) {
      onShow(result.sameLanguage ? null : result);
      return;
    }
    setState({ status: "loading" });
    try {
      const res = await api<{ translation: StoryTranslation }>(`/api/memories/${memory.id}/translate`);
      setState({ status: "idle", result: res.translation, forText: textKey });
      onShow(res.translation.sameLanguage ? null : res.translation);
    } catch (err) {
      setState({ status: "error", error: err instanceof ApiClientError ? t.message(err.message) : t("common.somethingWentWrong") });
    }
  }

  const linkClass = "font-medium text-accent hover:underline disabled:opacity-60";
  const showing = shown && result && shown === result;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted" aria-live="polite">
      <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
      </svg>
      {result?.sameLanguage ? (
        <span>{t("memory.translate.sameLanguage")}</span>
      ) : showing ? (
        <>
          <span>
            {t("memory.translate.originalLanguage", { language: languageName(result.sourceLang) })} ·{" "}
            {t("memory.translate.machineBy")}{" "}
            <a href={result.provider.url} target="_blank" rel="noopener" className="underline">
              {result.provider.name}
            </a>
          </span>
          <button type="button" onClick={() => onShow(null)} className={linkClass}>
            {t("memory.translate.showOriginal")}
          </button>
        </>
      ) : (
        <button type="button" onClick={translate} disabled={state.status === "loading"} className={linkClass}>
          {state.status === "loading" ? t("memory.translate.translating") : t("memory.translate.button")}
        </button>
      )}
      {state.status === "error" && (
        <span role="alert" className="text-danger">
          {state.error}
        </span>
      )}
    </div>
  );
}
