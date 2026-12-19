"use client";

import { createContext, useContext, useMemo } from "react";
import type { Locale } from "./config";
import type { Dictionary } from "./messages";
import { createTranslator, type Translator } from "./translator";

const I18nContext = createContext<Translator | null>(null);

/** Gives client components the current language. The root layout passes only that language's messages. */
export function I18nProvider({ locale, dictionary, children }: { locale: Locale; dictionary: Dictionary; children: React.ReactNode }) {
  const t = useMemo(() => createTranslator(locale, dictionary), [locale, dictionary]);
  return <I18nContext.Provider value={t}>{children}</I18nContext.Provider>;
}

/** Translator for client components: `const t = useT(); t("map.search.placeholder")`. */
export function useT(): Translator {
  const t = useContext(I18nContext);
  if (!t) throw new Error("useT() must be used inside <I18nProvider>");
  return t;
}
