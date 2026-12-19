import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { LOCALE_COOKIE, parseLocale, type Locale } from "./config";
import { getDictionary } from "./messages";
import { createTranslator } from "./translator";

/** The visitor's interface language (cookie set by the language switcher; English by default). */
export const getLocale = cache(async (): Promise<Locale> => {
  const jar = await cookies();
  return parseLocale(jar.get(LOCALE_COOKIE)?.value);
});

/** Translator for server components, route handlers and generateMetadata. */
export const getT = cache(async () => {
  const locale = await getLocale();
  return createTranslator(locale, getDictionary(locale));
});

/** Language of an API request, read from its cookie header. */
export function localeFromRequest(req: Request): Locale {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]+)`));
  return parseLocale(match?.[1]);
}

export function translatorFor(locale: Locale) {
  return createTranslator(locale, getDictionary(locale));
}
